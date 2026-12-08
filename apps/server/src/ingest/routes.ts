import { Hono } from "hono";

import { readIngestFreshness } from "./freshness";

export const ingestRoutes = new Hono().get("/health/ingest", async (c) => {
	try {
		const { lastFetchedAt, stale } = await readIngestFreshness(new Date());
		return c.json(
			{ status: stale ? ("stale" as const) : ("ok" as const), lastFetchedAt },
			stale ? 503 : 200,
		);
	} catch (error) {
		console.error("Ingest health check failed", error);
		return c.json({ status: "error" as const, lastFetchedAt: null }, 503);
	}
});
