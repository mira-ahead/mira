import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
	branchSlug,
	findBase,
	previewHtml,
	publishAssets,
	rawBase,
} from "./pr.mjs";

const git = (cwd, ...args) =>
	execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

function fixture() {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "pr-test-"));
	const remote = path.join(root, "remote.git");
	const repo = path.join(root, "repo");
	git(root, "init", "-q", "--bare", "-b", "main", remote);
	git(root, "init", "-q", "-b", "main", repo);
	git(repo, "config", "user.email", "test@example.com");
	git(repo, "config", "user.name", "Test");
	fs.writeFileSync(path.join(repo, "app.txt"), "app\n");
	git(repo, "add", "app.txt");
	git(repo, "commit", "-q", "-m", "init");
	git(repo, "remote", "add", "origin", remote);
	git(repo, "push", "-q", "origin", "main");
	git(repo, "switch", "-q", "-c", "feat/x");
	const png = (name, bytes) => {
		const file = path.join(root, name);
		fs.writeFileSync(file, Buffer.from(bytes));
		return file;
	};
	return { root, remote, repo, png };
}

test("parses ssh and https remotes", () => {
	const expected = "https://raw.githubusercontent.com/mira-ahead/mira";
	assert.equal(rawBase("git@github.com:mira-ahead/mira.git"), expected);
	assert.equal(rawBase("https://github.com/mira-ahead/mira.git"), expected);
	assert.equal(rawBase("https://github.com/mira-ahead/mira"), expected);
	assert.equal(rawBase("git@github.com-personal:mira-ahead/mira.git"), expected);
	assert.throws(() => rawBase("https://gitlab.com/a/b.git"));
	assert.throws(() => rawBase("https://github.com.evil.com/a/b.git"));
	assert.equal(branchSlug("feat/mira-shadcn-theme"), "feat-mira-shadcn-theme");
});

test("creates pr-assets as an orphan", () => {
	const { remote, repo, png } = fixture();
	const file = png("a.png", [1, 2, 3]);
	const { sha, paths } = publishAssets({
		repoDir: repo,
		branch: "feat/x",
		files: [file],
	});
	assert.deepEqual(paths, ["feat-x/a.png"]);
	assert.equal(git(remote, "rev-list", "--count", sha), "1");
	const stored = execFileSync("git", ["show", `${sha}:feat-x/a.png`], {
		cwd: remote,
	});
	assert.deepEqual([...stored], [1, 2, 3]);
	assert.equal(git(remote, "rev-parse", "pr-assets"), sha);
});

test("republish keeps old commit", () => {
	const { remote, repo, png } = fixture();
	const first = publishAssets({
		repoDir: repo,
		branch: "feat/x",
		files: [png("a.png", [1])],
	}).sha;
	const second = publishAssets({
		repoDir: repo,
		branch: "feat/x",
		files: [png("a.png", [2])],
	}).sha;
	assert.notEqual(first, second);
	assert.equal(git(remote, "rev-parse", `${second}^`), first);
	const old = execFileSync("git", ["show", `${first}:feat-x/a.png`], {
		cwd: remote,
	});
	assert.deepEqual([...old], [1]);
});

test("leaves the working branch untouched", () => {
	const { repo, png } = fixture();
	fs.writeFileSync(path.join(repo, "wip.txt"), "uncommitted\n");
	const before = {
		branch: git(repo, "branch", "--show-current"),
		head: git(repo, "rev-parse", "HEAD"),
		status: git(repo, "status", "--porcelain"),
		worktrees: git(repo, "worktree", "list"),
	};
	publishAssets({
		repoDir: repo,
		branch: "feat/x",
		files: [png("a.png", [9])],
	});
	assert.deepEqual(
		{
			branch: git(repo, "branch", "--show-current"),
			head: git(repo, "rev-parse", "HEAD"),
			status: git(repo, "status", "--porcelain"),
			worktrees: git(repo, "worktree", "list"),
		},
		before,
	);
});

function withFailingHook(repo) {
	const hooks = path.join(repo, ".husky", "_");
	fs.mkdirSync(hooks, { recursive: true });
	fs.writeFileSync(
		path.join(hooks, "pre-commit"),
		"#!/bin/sh\necho hook ran >&2\nexit 1\n",
		{ mode: 0o755 },
	);
	git(repo, "config", "core.hooksPath", hooks);
}

test("publishes without running a failing pre-commit hook", () => {
	const { repo, png } = fixture();
	withFailingHook(repo);
	const { sha } = publishAssets({
		repoDir: repo,
		branch: "feat/x",
		files: [png("a.png", [1])],
	});
	assert.match(sha, /^[0-9a-f]{40}$/);
	assert.equal(git(repo, "config", "core.hooksPath"), path.join(repo, ".husky", "_"));
	fs.writeFileSync(path.join(repo, "y.txt"), "y\n");
	git(repo, "add", "y.txt");
	assert.throws(() => git(repo, "commit", "-q", "-m", "y"), /hook ran|exit/i);
});

test("publish fails clearly and leaves body.md unchanged", () => {
	const { root, remote, repo, png } = fixture();
	const dir = path.join(root, "pr");
	fs.mkdirSync(path.join(dir, "shots"), { recursive: true });
	fs.copyFileSync(png("a.png", [1]), path.join(dir, "shots", "a.png"));
	const body = "![x](shots/a.png)\n";
	fs.writeFileSync(path.join(dir, "body.md"), body);
	// A broken author identity makes the commit fail regardless of hooks.
	// rawBase needs a github.com-looking remote: relocate the bare repo there.
	const ghRemote = path.join(root, "github.com", "o", "r.git");
	fs.mkdirSync(path.dirname(ghRemote), { recursive: true });
	fs.renameSync(remote, ghRemote);
	git(repo, "remote", "set-url", "origin", ghRemote);
	git(repo, "config", "user.useConfigOnly", "true");
	git(repo, "config", "--unset", "user.email");
	const result = spawnSync(
		"node",
		[fileURLToPath(new URL("./pr.mjs", import.meta.url)), "publish", dir],
		{
			cwd: repo,
			encoding: "utf8",
			env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" },
		},
	);
	assert.notEqual(result.status, 0);
	assert.match(result.stderr, /Screenshot commit on pr-assets failed/);
	assert.equal(fs.readFileSync(path.join(dir, "body.md"), "utf8"), body);
});

test("preview looks like the PR page", () => {
	const html = previewHtml({
		title: "feat: add <thing>",
		bodyHtml: "<h2>Context</h2>",
		branch: "feat/x",
		base: "feat/base",
		commits: 3,
	});
	assert.match(html, /<title>feat: add &lt;thing&gt;<\/title>/);
	assert.match(
		html,
		/wants to merge 3 commits into <code>feat\/base<\/code> from <code>feat\/x<\/code>/,
	);
	assert.match(html, /<div class="markdown-body"><h2>Context<\/h2><\/div>/);
	assert.match(html, /github-markdown-light/);
});

function commitOn(repo, file) {
	fs.writeFileSync(path.join(repo, file), `${file}\n`);
	git(repo, "add", file);
	git(repo, "commit", "-q", "-m", file);
}

test("finds main as the base of a branch made from main", () => {
	const { repo } = fixture();
	commitOn(repo, "x.txt");
	git(repo, "push", "-q", "origin", "feat/x");
	assert.equal(findBase(repo), "main");
});

test("finds the parent branch of a stacked branch", () => {
	const { repo } = fixture();
	commitOn(repo, "x.txt");
	git(repo, "push", "-q", "origin", "feat/x");
	git(repo, "switch", "-q", "-c", "feat/y");
	commitOn(repo, "y.txt");
	assert.equal(findBase(repo), "feat/x");
});

test("ignores pr-assets when looking for the base", () => {
	const { repo, png } = fixture();
	commitOn(repo, "x.txt");
	publishAssets({
		repoDir: repo,
		branch: "feat/x",
		files: [png("a.png", [1])],
	});
	assert.equal(findBase(repo), "main");
});
