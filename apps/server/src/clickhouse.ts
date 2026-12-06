import { createClient } from "@clickhouse/client-web";

import { ENV } from "./env.server";

export const clickhouse = createClient({
	url: ENV.CLICKHOUSE_URL,
	username: ENV.CLICKHOUSE_USER,
	password: ENV.CLICKHOUSE_PASSWORD,
	request_timeout: 5000,
});

export const isClickHouseReachable = async () => {
	try {
		const result = await clickhouse.query({
			query: "SELECT 1",
			format: "JSONEachRow",
		});
		await result.json();
		return true;
	} catch (error) {
		console.error("ClickHouse health check failed", error);
		return false;
	}
};

// The cron runs at 9:35, 14:35 and 20:35 Paris time: the longest gap is 13 hours.
const INGEST_STALE_AFTER_MS = 18 * 60 * 60 * 1000;

export const readIngestFreshness = async (now: Date) => {
	const result = await clickhouse.query({
		query:
			"SELECT toUnixTimestamp(max(fetched_at)) AS last_fetched_at FROM elevators",
		format: "JSONEachRow",
	});
	const [row] = await result.json<{ last_fetched_at: number }>();
	if (!row?.last_fetched_at) return { lastFetchedAt: null, stale: true };
	const lastFetchedAt = new Date(row.last_fetched_at * 1000);
	return {
		lastFetchedAt: lastFetchedAt.toISOString(),
		stale: now.getTime() - lastFetchedAt.getTime() > INGEST_STALE_AFTER_MS,
	};
};
