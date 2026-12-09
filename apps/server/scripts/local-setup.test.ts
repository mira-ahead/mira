import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
	clickHouseHttpPort,
	describeClickHouseFailure,
	describeCollectionFailure,
	envFileNames,
	ingestAccountStatements,
	isLocalClickHouse,
	isTransientFailure,
	keyCheckProblem,
	missingVariables,
	parseEnvFile,
	requireVariables,
	SCHEMA_FILES,
	SetupError,
	splitStatements,
} from "./local-setup";

const complete = {
	CLICKHOUSE_URL: "http://localhost:8123",
	CLICKHOUSE_USER: "mira",
	CLICKHOUSE_PASSWORD: "a",
	CLICKHOUSE_INGEST_USER: "mira_ingest",
	CLICKHOUSE_INGEST_PASSWORD: "b",
	IDFM_API_KEY: "c",
	PRIM_API_KEY: "d",
	MISTRAL_API_KEY: "e",
};

describe("parseEnvFile", () => {
	it("reads values, quotes, comments and export", () => {
		expect(
			parseEnvFile(
				[
					"# comment",
					"A=1",
					"export B = two # inline",
					'C="with # hash"',
					"D='single'",
					'E=""',
					"not a line",
				].join("\n"),
			),
		).toEqual({ A: "1", B: "two", C: "with # hash", D: "single", E: "" });
	});

	it("ignores a bare KEY= so it does not override another file", () => {
		expect(parseEnvFile("A=\nB= # nothing\nC=1")).toEqual({ C: "1" });
	});
});

describe("envFileNames", () => {
	it("lists the files from lowest to highest precedence", () => {
		expect(envFileNames("development")).toEqual([
			".env",
			".env.local",
			".env.development",
			".env.development.local",
		]);
	});
});

describe("isTransientFailure", () => {
	it("retries while ClickHouse is unreachable or failing server-side", () => {
		expect(
			isTransientFailure({ kind: "unreachable", detail: "ECONNREFUSED" }),
		).toBe(true);
		expect(isTransientFailure({ kind: "error", status: 503, body: "" })).toBe(
			true,
		);
	});

	it("gives up on a client error, a refusal or an unknown host", () => {
		expect(isTransientFailure({ kind: "error", status: 404, body: "" })).toBe(
			false,
		);
		expect(
			isTransientFailure({ kind: "rejected", status: 401, body: "" }),
		).toBe(false);
		expect(
			isTransientFailure({
				kind: "unreachable",
				detail: "ENOTFOUND getaddrinfo",
			}),
		).toBe(false);
	});
});

describe("requireVariables", () => {
	it("accepts a complete configuration", () => {
		expect(() => requireVariables(complete)).not.toThrow();
	});

	it("names every missing variable, without echoing any value", () => {
		const env = { ...complete, IDFM_API_KEY: "", MISTRAL_API_KEY: undefined };
		expect(missingVariables(env).map(({ name }) => name)).toEqual([
			"IDFM_API_KEY",
			"MISTRAL_API_KEY",
		]);
		expect(() => requireVariables(env)).toThrow(SetupError);
		expect(() => requireVariables(env)).toThrow(
			/IDFM_API_KEY[\s\S]*MISTRAL_API_KEY/,
		);
		expect(() => requireVariables(env)).toThrow(/\.env\.example/);
		expect(() => requireVariables(env)).not.toThrow(/CLICKHOUSE_PASSWORD/);
	});

	it("treats blank values as missing", () => {
		expect(missingVariables({ ...complete, PRIM_API_KEY: "  " })).toHaveLength(
			1,
		);
	});
});

describe("ClickHouse target", () => {
	it("starts Docker only for local URLs", () => {
		expect(isLocalClickHouse("http://localhost:8123")).toBe(true);
		expect(isLocalClickHouse("http://127.0.0.1:8123")).toBe(true);
		expect(isLocalClickHouse("http://[::1]:8123")).toBe(true);
		expect(
			isLocalClickHouse("https://abc.eu-west-1.aws.clickhouse.cloud:8443"),
		).toBe(false);
	});

	it("reads the port of the URL", () => {
		expect(clickHouseHttpPort("http://localhost:18123")).toBe("18123");
		expect(clickHouseHttpPort("https://host.example")).toBe("443");
	});

	it("rejects a URL that is not one", () => {
		expect(() => isLocalClickHouse("localhost")).toThrow(/not a valid URL/);
	});

	it("explains a rejected local password", () => {
		const message = describeClickHouseFailure(
			{ kind: "rejected", status: 516, body: "" },
			{ url: "http://localhost:8123", local: true },
		);
		expect(message).toContain("Another ClickHouse");
	});
});

describe("splitStatements", () => {
	it("splits on semicolons and drops comments", () => {
		expect(
			splitStatements(
				"-- a; comment\nCREATE TABLE a (x Int8);\n\nCREATE VIEW b AS SELECT 1; -- end\n",
			),
		).toEqual(["CREATE TABLE a (x Int8)", "CREATE VIEW b AS SELECT 1"]);
	});

	it("drops block and hash comments that hold semicolons", () => {
		expect(
			splitStatements(
				"/* drops; recreates */ SELECT 1; # note; here\nSELECT 2 /* a; b */;",
			),
		).toEqual(["SELECT 1", "SELECT 2"]);
	});

	it("keeps semicolons and dashes inside strings", () => {
		expect(splitStatements("SELECT 'a;b -- c', 'it\\'s;'; SELECT 2")).toEqual([
			"SELECT 'a;b -- c', 'it\\'s;'",
			"SELECT 2",
		]);
	});

	it("splits the schema files of the repository", () => {
		const counts = SCHEMA_FILES.map(
			(file) =>
				splitStatements(
					readFileSync(join(import.meta.dirname, "../sql", file), "utf8"),
				).length,
		);
		expect(counts).toEqual([1, 2, 1]);
	});

	it("applies the table before the views that read it", () => {
		expect(SCHEMA_FILES.indexOf("lift-status-raw.sql")).toBeLessThan(
			SCHEMA_FILES.indexOf("elevator-views.sql"),
		);
	});
});

describe("ingestAccountStatements", () => {
	it("grants insert on the raw table and escapes the password", () => {
		const statements = ingestAccountStatements("mira_ingest", "p'w\\d");
		expect(statements[0]).toBe(
			"CREATE USER IF NOT EXISTS `mira_ingest` IDENTIFIED BY 'p\\'w\\\\d'",
		);
		expect(statements.join("\n")).toContain(
			"GRANT INSERT ON lift_status_raw TO `mira_ingest`",
		);
	});

	it("refuses a user name that is not an identifier", () => {
		expect(() => ingestAccountStatements("a`; DROP", "x")).toThrow(SetupError);
	});
});

describe("describeCollectionFailure", () => {
	it("points at the IDFM key when IDFM rejects it", () => {
		expect(
			describeCollectionFailure("IDFM export failed with status 401"),
		).toContain("IDFM rejected IDFM_API_KEY");
	});

	it("points at the ingest account when the insert fails", () => {
		expect(
			describeCollectionFailure(
				"ClickHouse insert failed with status 403: denied",
			),
		).toContain("CLICKHOUSE_INGEST_USER");
	});

	it("leaves other messages alone", () => {
		expect(describeCollectionFailure("boom")).toBe("boom");
	});
});

describe("keyCheckProblem", () => {
	const check = { name: "PRIM_API_KEY", service: "PRIM" } as const;

	it("accepts a key the service answers 2xx to", () => {
		expect(keyCheckProblem(check, 200)).toBeNull();
	});

	it("fails on a refusal and names the variable", () => {
		expect(keyCheckProblem(check, 401)).toEqual({
			fatal: true,
			message: expect.stringContaining("PRIM rejected PRIM_API_KEY"),
		});
		expect(keyCheckProblem(check, 403)?.fatal).toBe(true);
	});

	it("only warns when the service does not answer or fails", () => {
		expect(keyCheckProblem(check, null)?.fatal).toBe(false);
		expect(keyCheckProblem(check, 503)?.fatal).toBe(false);
	});
});
