// One IDFM collection with the production ingest code. Run by `pnpm setup:local` under `varlock run`.
import "./stream-fetch";

import { collect } from "../src/ingest/ingest";
import { describeCollectionFailure } from "./local-setup";

try {
	await collect();
} catch (error) {
	const message = error instanceof Error ? error.message : String(error);
	console.error(
		`Initial IDFM collection failed: ${describeCollectionFailure(message)}`,
	);
	process.exitCode = 1;
}
