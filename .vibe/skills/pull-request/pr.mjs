#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { captureShots } from "../brainstorming-to-artefact/brainstorm.mjs";

const ASSETS_BRANCH = "pr-assets";

const git = (cwd, ...args) =>
	execFileSync("git", args, {
		cwd,
		encoding: "utf8",
		stdio: ["ignore", "pipe", "pipe"],
	}).trim();

export function branchSlug(branch) {
	return branch.replaceAll("/", "-");
}

export function rawBase(remoteUrl) {
	const match = remoteUrl.match(/github\.com(?:-[\w.-]+)?[:/]([^/]+)\/(.+?)(?:\.git)?\/?$/);
	if (!match) throw new Error(`Not a GitHub remote: ${remoteUrl}`);
	return `https://raw.githubusercontent.com/${match[1]}/${match[2]}`;
}

const escapeHtml = (text) =>
	String(text).replace(
		/[&<>"]/g,
		(c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
	);

export function previewHtml({ title, bodyHtml, branch, base, commits }) {
	const t = escapeHtml(title);
	return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${t}</title>
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/github-markdown-css/5.8.1/github-markdown-light.min.css">
<style>
body{margin:0;background:#fff;color:#1f2328;font:14px -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif}
.wrap{max-width:1012px;margin:0 auto;padding:24px 16px 64px}
h1.t{font-size:32px;font-weight:400;margin:0 0 8px}
.meta{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding-bottom:16px;border-bottom:1px solid #d1d9e0;margin-bottom:24px;color:#59636e}
.state{background:#1f883d;color:#fff;border-radius:2em;padding:5px 12px;font-weight:500}
.meta code{background:#ddf4ff;color:#0969da;border-radius:6px;padding:2px 6px;font-size:12px}
.box{border:1px solid #d1d9e0;border-radius:6px}
.box .hd{background:#f6f8fa;border-bottom:1px solid #d1d9e0;padding:8px 16px;color:#59636e;border-radius:6px 6px 0 0}
.markdown-body{padding:16px}
.markdown-body img{border:1px solid #d1d9e0;border-radius:6px}
</style></head><body><div class="wrap">
<h1 class="t">${t}</h1>
<div class="meta"><span class="state">Preview</span> wants to merge ${commits} commits into <code>${escapeHtml(base)}</code> from <code>${escapeHtml(branch)}</code></div>
<div class="box"><div class="hd">Description</div><div class="markdown-body">${bodyHtml}</div></div>
</div></body></html>
`;
}

export function findBase(repoDir, remote = "origin") {
	const current = git(repoDir, "branch", "--show-current");
	const skip = new Set(["HEAD", ASSETS_BRANCH, current]);
	const prefix = `${remote}/`;
	const candidates = git(
		repoDir,
		"for-each-ref",
		"--format=%(refname:short)",
		`refs/remotes/${remote}`,
	)
		.split("\n")
		.filter(
			(ref) => ref.startsWith(prefix) && !skip.has(ref.slice(prefix.length)),
		);
	let best = { name: "main", ahead: Number.POSITIVE_INFINITY };
	for (const ref of candidates) {
		try {
			git(repoDir, "merge-base", "--is-ancestor", ref, "HEAD");
		} catch {
			continue;
		}
		const ahead = Number(git(repoDir, "rev-list", "--count", `${ref}..HEAD`));
		const name = ref.slice(prefix.length);
		if (ahead < best.ahead || (ahead === best.ahead && name === "main")) {
			best = { name, ahead };
		}
	}
	return best.name;
}

function remoteHasAssets(repoDir, remote) {
	return git(repoDir, "ls-remote", "--heads", remote, ASSETS_BRANCH) !== "";
}

export function publishAssets({ repoDir, branch, files, remote = "origin" }) {
	const slug = branchSlug(branch);
	const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pr-assets-"));
	const worktree = path.join(tmp, "wt");
	const localRef = `refs/heads/${ASSETS_BRANCH}`;
	try {
		if (remoteHasAssets(repoDir, remote)) {
			git(repoDir, "fetch", "-q", remote, `+${localRef}:${localRef}`);
			git(repoDir, "worktree", "add", "-q", worktree, ASSETS_BRANCH);
		} else {
			git(
				repoDir,
				"worktree",
				"add",
				"-q",
				"--orphan",
				"-b",
				ASSETS_BRANCH,
				worktree,
			);
		}
		const target = path.join(worktree, slug);
		fs.mkdirSync(target, { recursive: true });
		const paths = files.map((file) => {
			const name = path.basename(file);
			fs.copyFileSync(file, path.join(target, name));
			return `${slug}/${name}`;
		});
		git(worktree, "add", "--", ...paths);
		// PNG-only commit: skip repository hooks for this one Git process, without
		// touching persistent config or the PR branch's own commits.
		try {
			git(
				worktree,
				"-c",
				`core.hooksPath=${os.devNull}`,
				"commit",
				"-q",
				"--no-verify",
				"-m",
				`chore: screenshots for ${branch}`,
			);
		} catch (error) {
			const detail = String(error.stderr || error.message).trim();
			throw new Error(`Screenshot commit on ${ASSETS_BRANCH} failed: ${detail}`);
		}
		git(worktree, "push", "-q", remote, ASSETS_BRANCH);
		return { sha: git(worktree, "rev-parse", "HEAD"), paths };
	} finally {
		try {
			git(repoDir, "worktree", "remove", "--force", worktree);
		} catch {}
		fs.rmSync(tmp, { recursive: true, force: true });
	}
}

async function shots(dir) {
	const { shots = [] } = JSON.parse(
		fs.readFileSync(path.join(dir, "pr.json"), "utf8"),
	);
	return captureShots(shots, path.join(dir, "shots"));
}

function publish(dir) {
	const repoDir = git(process.cwd(), "rev-parse", "--show-toplevel");
	const branch = git(repoDir, "branch", "--show-current");
	const shotsDir = path.join(dir, "shots");
	const files = fs.existsSync(shotsDir)
		? fs
				.readdirSync(shotsDir)
				.filter((f) => f.endsWith(".png"))
				.map((f) => path.join(shotsDir, f))
		: [];
	if (!files.length) {
		console.log("No screenshot to publish.");
		return 0;
	}
	const base = rawBase(git(repoDir, "remote", "get-url", "origin"));
	const { sha, paths } = publishAssets({ repoDir, branch, files });
	const bodyFile = path.join(dir, "body.md");
	let body = fs.readFileSync(bodyFile, "utf8");
	for (const rel of paths) {
		const url = `${base}/${sha}/${rel}`;
		body = body.replaceAll(`shots/${path.basename(rel)}`, url);
		console.log(url);
	}
	fs.writeFileSync(bodyFile, body);
	return 0;
}

function preview(dir, title, baseArg) {
	if (!title) {
		console.error(
			'Usage: node pr.mjs preview <dir> --title "<title>" [--base <branch>]',
		);
		return 2;
	}
	const repoDir = git(process.cwd(), "rev-parse", "--show-toplevel");
	const branch = git(repoDir, "branch", "--show-current");
	const base = baseArg || findBase(repoDir);
	const commits = Number(
		git(repoDir, "rev-list", "--count", `origin/${base}..HEAD`),
	);
	const bodyHtml = execFileSync(
		"gh",
		["api", "markdown", "-f", "mode=gfm", "-F", "text=@body.md"],
		{ cwd: dir, encoding: "utf8" },
	);
	const target = path.join(dir, "preview.html");
	fs.writeFileSync(
		target,
		previewHtml({ title, bodyHtml, branch, base, commits }),
	);
	console.log(target);
	return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [command, dirArg, ...rest] = process.argv.slice(2);
	const dir = path.resolve(dirArg || ".");
	const option = (name) => {
		const index = rest.indexOf(name);
		return index === -1 ? "" : rest[index + 1];
	};
	if (command === "base") {
		console.log(findBase(git(process.cwd(), "rev-parse", "--show-toplevel")));
		process.exit(0);
	} else if (command === "shots") process.exit(await shots(dir));
	else if (command === "preview")
		process.exit(preview(dir, option("--title"), option("--base")));
	else if (command === "publish") {
		try {
			process.exit(publish(dir));
		} catch (error) {
			console.error(error.message);
			process.exit(1);
		}
	}
	else {
		console.error("Usage: node pr.mjs <base|shots|preview|publish> [dir]");
		process.exit(2);
	}
}
