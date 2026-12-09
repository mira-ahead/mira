// Pure helpers of `pnpm setup:local`. No env import here: tests and the collect script load this file.

export class SetupError extends Error {
	override name = "SetupError";
}

// The live schema, in dependency order: the views read lift_status_raw.
// Left out on purpose: elevator-availability-hourly.sql reads the Dispotrains history tables, and
// backtest.sql holds evaluation results. Only the ML code uses them, the application never does.
export const SCHEMA_FILES = [
	"lift-status-raw.sql",
	"elevator-views.sql",
	"forecasts.sql",
] as const;

type Variable = { name: VariableName; hint: string };

export type VariableName =
	| "CLICKHOUSE_URL"
	| "CLICKHOUSE_USER"
	| "CLICKHOUSE_PASSWORD"
	| "CLICKHOUSE_INGEST_USER"
	| "CLICKHOUSE_INGEST_PASSWORD"
	| "IDFM_API_KEY"
	| "PRIM_API_KEY"
	| "MISTRAL_API_KEY";

export type Config = Record<VariableName, string>;

export const REQUIRED_VARIABLES: Variable[] = [
	{
		name: "CLICKHOUSE_URL",
		hint: "http://localhost:8123 for the local Docker ClickHouse",
	},
	{ name: "CLICKHOUSE_USER", hint: "the ClickHouse user, e.g. mira" },
	{
		name: "CLICKHOUSE_PASSWORD",
		hint: "any password for local ClickHouse, your Cloud password otherwise",
	},
	{
		name: "CLICKHOUSE_INGEST_USER",
		hint: "the account that inserts lift statuses, e.g. mira_ingest",
	},
	{
		name: "CLICKHOUSE_INGEST_PASSWORD",
		hint: "any password for local ClickHouse",
	},
	{
		name: "IDFM_API_KEY",
		hint: "from your account on https://data.iledefrance-mobilites.fr",
	},
	{
		name: "PRIM_API_KEY",
		hint: "from your account on https://prim.iledefrance-mobilites.fr",
	},
	{ name: "MISTRAL_API_KEY", hint: "from https://console.mistral.ai" },
];

export type Env = Record<string, string | undefined>;

export const parseEnvFile = (text: string): Record<string, string> => {
	const values: Record<string, string> = {};
	for (const rawLine of text.split(/\r?\n/)) {
		const line = rawLine.trim();
		if (!line || line.startsWith("#")) continue;
		const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(
			line,
		);
		if (!(match?.[1] !== undefined && match[2] !== undefined)) continue;
		let value = match[2].trim();
		const quote = value[0];
		if (
			(quote === '"' || quote === "'") &&
			value.endsWith(quote) &&
			value.length >= 2
		) {
			value = value.slice(1, -1);
		} else {
			value = value.replace(/\s+#.*$/, "");
		}
		values[match[1]] = value;
	}
	return values;
};

export const missingVariables = (env: Env): Variable[] =>
	REQUIRED_VARIABLES.filter(({ name }) => !env[name]?.trim());

export const requireVariables = (env: Env): Config => {
	const missing = missingVariables(env);
	if (missing.length === 0) return env as Config;
	throw new SetupError(
		[
			"Missing credentials in apps/server/.env:",
			...missing.map(({ name, hint }) => `  ${name}  ${hint}`),
			"",
			"Start from the template: cp apps/server/.env.example apps/server/.env",
		].join("\n"),
	);
};

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

const parseUrl = (value: string) => {
	try {
		return new URL(value);
	} catch {
		throw new SetupError(
			"CLICKHOUSE_URL is not a valid URL, expected e.g. http://localhost:8123",
		);
	}
};

// A local URL means the Docker ClickHouse of compose.yaml, anything else is an external server.
export const isLocalClickHouse = (value: string) =>
	LOCAL_HOSTS.has(parseUrl(value).hostname);

export const clickHouseHttpPort = (value: string) => {
	const url = parseUrl(value);
	return url.port || (url.protocol === "https:" ? "443" : "80");
};

// Splits a SQL file into statements. Quotes hide `;` and `--`, comments are dropped.
export const splitStatements = (sql: string): string[] => {
	const statements: string[] = [];
	let current = "";
	let quote: string | null = null;
	for (let i = 0; i < sql.length; i++) {
		const char = sql[i] as string;
		if (quote) {
			current += char;
			if (char === "\\") {
				current += sql[++i] ?? "";
			} else if (char === quote) {
				quote = null;
			}
		} else if (char === "-" && sql[i + 1] === "-") {
			while (i < sql.length && sql[i] !== "\n") i++;
			current += "\n";
		} else if (char === "'" || char === '"' || char === "`") {
			quote = char;
			current += char;
		} else if (char === ";") {
			statements.push(current.trim());
			current = "";
		} else {
			current += char;
		}
	}
	statements.push(current.trim());
	return statements.filter(Boolean);
};

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

const identifier = (value: string, name: string) => {
	if (!IDENTIFIER.test(value)) {
		throw new SetupError(
			`${name} must start with a letter or underscore and hold only letters, digits and underscores`,
		);
	}
	return `\`${value}\``;
};

const literal = (value: string) =>
	`'${value.replaceAll("\\", "\\\\").replaceAll("'", "\\'")}'`;

// Same rights as the production `ingest` account (mira-docs/acces-clickhouse.md).
export const ingestAccountStatements = (user: string, password: string) => {
	const name = identifier(user, "CLICKHOUSE_INGEST_USER");
	return [
		`CREATE USER IF NOT EXISTS ${name} IDENTIFIED BY ${literal(password)}`,
		// Keeps the account in step with .env when the password changes.
		`ALTER USER ${name} IDENTIFIED BY ${literal(password)}`,
		`GRANT INSERT ON lift_status_raw TO ${name}`,
		`GRANT SELECT(fetched_at) ON lift_status_raw TO ${name}`,
	];
};

export type ClickHouseFailure =
	| { kind: "unreachable"; detail: string }
	| { kind: "rejected"; status: number; body: string }
	| { kind: "error"; status: number; body: string };

export const describeClickHouseFailure = (
	failure: ClickHouseFailure,
	target: { url: string; local: boolean },
) => {
	if (failure.kind === "unreachable") {
		return target.local
			? `ClickHouse at ${target.url} did not answer${failure.detail ? ` (${failure.detail})` : ""}. Check that Docker is running and that the port is free.`
			: `ClickHouse at ${target.url} did not answer${failure.detail ? ` (${failure.detail})` : ""}. Check CLICKHOUSE_URL, and that a ClickHouse Cloud service is running (it may be idle).`;
	}
	if (failure.kind === "rejected") {
		return target.local
			? "ClickHouse rejected CLICKHOUSE_USER / CLICKHOUSE_PASSWORD. Another ClickHouse may be listening on that port: stop it, or change the port in CLICKHOUSE_URL."
			: "ClickHouse rejected CLICKHOUSE_USER / CLICKHOUSE_PASSWORD: check them in apps/server/.env.";
	}
	return `ClickHouse answered ${failure.status}: ${failure.body.slice(0, 300)}`;
};

// Turns the error of the ingest code into a setup message that says what to fix.
export const describeCollectionFailure = (message: string) => {
	const status = /IDFM export failed with status (\d+)/.exec(message)?.[1];
	if (status === "401" || status === "403") {
		return `${message}\nIDFM rejected IDFM_API_KEY: check the key of your https://data.iledefrance-mobilites.fr account, which needs access to the lift dataset (etat-des-ascenseurs).`;
	}
	if (message.includes("ClickHouse insert failed")) {
		return `${message}\nCheck CLICKHOUSE_INGEST_USER and CLICKHOUSE_INGEST_PASSWORD. On local ClickHouse, run \`pnpm setup:local\` again to recreate the account.`;
	}
	return message;
};

export type KeyCheck = {
	name: "PRIM_API_KEY" | "MISTRAL_API_KEY";
	service: string;
	url: string;
	headers: (key: string) => Record<string, string>;
};

// Cheap authenticated reads, to learn that a key is refused before the app fails on it.
export const KEY_CHECKS: KeyCheck[] = [
	{
		name: "PRIM_API_KEY",
		service: "PRIM",
		url: "https://prim.iledefrance-mobilites.fr/marketplace/v2/navitia/places?q=chatelet&count=1",
		headers: (key) => ({ apiKey: key }),
	},
	{
		name: "MISTRAL_API_KEY",
		service: "Mistral",
		url: "https://api.mistral.ai/v1/models",
		headers: (key) => ({ Authorization: `Bearer ${key}` }),
	},
];

// Only a refusal is certain: a timeout or a 5xx says nothing about the key.
export const keyCheckProblem = (
	check: Pick<KeyCheck, "name" | "service">,
	status: number | null,
): { fatal: boolean; message: string } | null => {
	if (status !== null && status >= 200 && status < 300) return null;
	if (status === 401 || status === 403) {
		return {
			fatal: true,
			message: `${check.service} rejected ${check.name} (status ${status}): check the key in apps/server/.env.`,
		};
	}
	return {
		fatal: false,
		message: `Could not check ${check.name} with ${check.service} (${status === null ? "no answer" : `status ${status}`}). Continuing: the app will fail if the key is wrong.`,
	};
};
