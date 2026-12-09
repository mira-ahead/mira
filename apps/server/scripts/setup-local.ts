// `pnpm setup:local`: from a clean clone to a ClickHouse the app can run against.
// Starts ClickHouse (Docker, local URLs only), waits for it, applies the live schema,
// then collects the IDFM lift statuses once with the ingest code of the cron.
// Safe to run again: the schema uses IF NOT EXISTS / OR REPLACE, data stays in the Docker volume.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import {
	type ClickHouseFailure,
	type Config,
	clickHouseHttpPort,
	describeClickHouseFailure,
	type Env,
	ingestAccountStatements,
	isLocalClickHouse,
	KEY_CHECKS,
	keyCheckProblem,
	parseEnvFile,
	REQUIRED_VARIABLES,
	requireVariables,
	SCHEMA_FILES,
	SetupError,
	splitStatements,
} from "./local-setup";

const serverDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repoDir = resolve(serverDir, "../..");
const READY_TIMEOUT_MS = 120_000;

// This script runs outside the Worker and varlock: the shell and the .env files are its only inputs.
// biome-ignore lint/style/noProcessEnv: setup tooling, not application code
const shellEnv: Env = process.env;

const args = new Set(process.argv.slice(2));
const skipCollect = args.has("--skip-collect");
const noDocker = args.has("--no-docker");
const skipKeyChecks = args.has("--skip-key-checks");

const step = (message: string) => console.info(`\n▸ ${message}`);

const loadEnv = (): Env => {
	const values: Env = {};
	for (const file of [".env", ".env.local"]) {
		const path = join(serverDir, file);
		if (existsSync(path)) {
			Object.assign(values, parseEnvFile(readFileSync(path, "utf8")));
		}
	}
	// Variables of the shell win over the files, like in varlock.
	for (const { name } of REQUIRED_VARIABLES) {
		if (shellEnv[name]) values[name] = shellEnv[name];
	}
	return values;
};

class ClickHouseError extends Error {
	constructor(readonly failure: ClickHouseFailure) {
		super(failure.kind);
	}
}

const query = async (
	config: Config,
	user: string,
	password: string,
	sql: string,
) => {
	let response: Response;
	try {
		response = await fetch(config.CLICKHOUSE_URL, {
			method: "POST",
			headers: { "X-ClickHouse-User": user, "X-ClickHouse-Key": password },
			body: sql,
			signal: AbortSignal.timeout(30_000),
		});
	} catch (error) {
		const cause = error instanceof Error ? error.cause : undefined;
		const code =
			cause instanceof Error && "code" in cause ? String(cause.code) : "";
		const detail = [code, cause instanceof Error ? cause.message : ""]
			.filter(Boolean)
			.join(" ")
			.trim();
		throw new ClickHouseError({ kind: "unreachable", detail });
	}
	const body = await response.text();
	if (response.ok) return body;
	const rejected =
		response.status === 401 ||
		response.status === 403 ||
		/AUTHENTICATION_FAILED|REQUIRED_PASSWORD/.test(body);
	throw new ClickHouseError({
		kind: rejected ? "rejected" : "error",
		status: response.status,
		body,
	});
};

const waitUntilReady = async (config: Config, local: boolean) => {
	const deadline = Date.now() + READY_TIMEOUT_MS;
	let announced = false;
	for (;;) {
		try {
			await query(
				config,
				config.CLICKHOUSE_USER,
				config.CLICKHOUSE_PASSWORD,
				"SELECT 1",
			);
			return;
		} catch (error) {
			if (!(error instanceof ClickHouseError)) throw error;
			// A wrong password does not get better by waiting.
			if (error.failure.kind === "rejected" || Date.now() >= deadline) {
				throw new SetupError(
					describeClickHouseFailure(error.failure, {
						url: config.CLICKHOUSE_URL,
						local,
					}),
				);
			}
			if (!announced) {
				console.info("  waiting for ClickHouse to answer (up to 2 minutes)...");
				announced = true;
			}
			await sleep(2000);
		}
	}
};

const startDocker = (config: Config) => {
	const check = spawnSync("docker", ["compose", "version"], {
		stdio: "ignore",
	});
	if (check.error || check.status !== 0) {
		throw new SetupError(
			"Docker Compose is not available. Install Docker (https://docs.docker.com/get-docker/), or point CLICKHOUSE_URL at ClickHouse Cloud.",
		);
	}
	const daemon = spawnSync("docker", ["info"], { stdio: "ignore" });
	if (daemon.status !== 0) {
		throw new SetupError(
			"Docker is installed but its daemon is not running. Start Docker (Docker Desktop, OrbStack...) and run `pnpm setup:local` again.",
		);
	}
	const result = spawnSync(
		"docker",
		["compose", "up", "-d", "--wait", "--wait-timeout", "120"],
		{
			cwd: repoDir,
			stdio: "inherit",
			env: {
				...shellEnv,
				CLICKHOUSE_USER: config.CLICKHOUSE_USER,
				CLICKHOUSE_PASSWORD: config.CLICKHOUSE_PASSWORD,
				CLICKHOUSE_HTTP_PORT: clickHouseHttpPort(config.CLICKHOUSE_URL),
			},
		},
	);
	if (result.status !== 0) {
		throw new SetupError(
			"`docker compose up` failed, see above. Check that the Docker daemon is running and that the port of CLICKHOUSE_URL is free (`lsof -nP -iTCP:<port> -sTCP:LISTEN`).",
		);
	}
};

const collect = (config: Config) => {
	const result = spawnSync(
		"pnpm",
		["exec", "varlock", "run", "--", "tsx", "scripts/collect-once.ts"],
		{ cwd: serverDir, stdio: "inherit", env: { ...shellEnv, ...config } },
	);
	if (result.status !== 0) {
		throw new SetupError(
			"The initial collection failed, see above. The schema is in place: fix the cause, then run `pnpm setup:local` again.",
		);
	}
};

const checkKeys = async (config: Config) => {
	for (const check of KEY_CHECKS) {
		const status = await fetch(check.url, {
			headers: check.headers(config[check.name]),
			signal: AbortSignal.timeout(10_000),
		}).then(
			(response) => response.status,
			() => null,
		);
		const problem = keyCheckProblem(check, status);
		if (problem?.fatal) throw new SetupError(problem.message);
		console.info(
			problem ? `  ! ${problem.message}` : `  ${check.name} accepted`,
		);
	}
};

const run = async () => {
	const config = requireVariables(loadEnv());
	const url = config.CLICKHOUSE_URL;
	const local = isLocalClickHouse(url);
	const useDocker = local && !noDocker;

	if (skipKeyChecks) {
		console.info(
			"\nSkipped the PRIM and Mistral key checks (--skip-key-checks).",
		);
	} else {
		step("Checking the API keys");
		await checkKeys(config);
	}

	step(
		useDocker
			? "Starting ClickHouse (docker compose)"
			: `Using the ClickHouse at ${new URL(url).host}`,
	);
	if (useDocker) startDocker(config);
	await waitUntilReady(config, local);
	console.info("ClickHouse is ready");

	const admin = async (sql: string) => {
		try {
			return await query(
				config,
				config.CLICKHOUSE_USER,
				config.CLICKHOUSE_PASSWORD,
				sql,
			);
		} catch (error) {
			if (!(error instanceof ClickHouseError)) throw error;
			throw new SetupError(
				describeClickHouseFailure(error.failure, { url, local }),
			);
		}
	};

	step("Applying the live schema");
	for (const file of SCHEMA_FILES) {
		const statements = splitStatements(
			readFileSync(join(serverDir, "sql", file), "utf8"),
		);
		for (const statement of statements) await admin(statement);
		console.info(
			`  ${file} (${statements.length} statement${statements.length === 1 ? "" : "s"})`,
		);
	}

	// A remote server has its own accounts: only the local one is created here.
	if (useDocker && config.CLICKHOUSE_INGEST_USER !== config.CLICKHOUSE_USER) {
		step(`Creating the ingest account ${config.CLICKHOUSE_INGEST_USER}`);
		for (const statement of ingestAccountStatements(
			config.CLICKHOUSE_INGEST_USER,
			config.CLICKHOUSE_INGEST_PASSWORD,
		)) {
			await admin(statement);
		}
	}

	if (skipCollect) {
		console.info("\nSkipped the initial collection (--skip-collect).");
	} else {
		step("Collecting the IDFM lift statuses");
		collect(config);
		const [row] = (
			await admin(
				"SELECT count() AS elevators, toString(max(fetched_at)) AS last_reading FROM elevators FORMAT JSONEachRow",
			)
		).split("\n");
		const { elevators, last_reading } = JSON.parse(row ?? "{}") as {
			elevators?: string;
			last_reading?: string;
		};
		console.info(`${elevators} elevators, last reading at ${last_reading}`);
	}

	console.info(
		"\nDone. Start the app with `pnpm dev`.\nThe forecasts table is empty until forecasts are loaded: Mira says a passage forecast is unavailable rather than guessing.",
	);
};

run().catch((error) => {
	if (error instanceof SetupError) {
		console.error(`\n✗ ${error.message}`);
	} else {
		console.error("\n✗ Setup failed unexpectedly:", error);
	}
	process.exitCode = 1;
});
