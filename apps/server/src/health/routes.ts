import { Hono } from "hono";

import { isClickHouseReachable } from "./health";

export const healthRoutes = new Hono()
	.get("/health", (c) => c.json({ status: "ok" }))
	.get("/health/clickhouse", async (c) =>
		(await isClickHouseReachable())
			? c.json({ status: "ok" }, 200)
			: c.json({ status: "error" }, 503),
	)
	.get("/", (c) => c.text("OK"));
