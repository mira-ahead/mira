import { createMistral } from "@ai-sdk/mistral";
import { propagateAttributes } from "@langfuse/tracing";
import {
	convertToModelMessages,
	createUIMessageStreamResponse,
	isStepCount,
	streamText,
	toUIMessageStream,
} from "ai";
import { Hono } from "hono";
import { logger } from "hono/logger";

import { MODEL_ID, SYSTEM_PROMPT, tools } from "./agent";
import { isClickHouseReachable, readIngestFreshness } from "./clickhouse";
import { DEMO_ROUTES } from "./demo-routes";
import { findElevator, listElevators } from "./elevators";
import { ENV } from "./env.server";
import { findLatestRun, isWithinNext24Hours, toForecast } from "./forecasts";
import { assessJourney, hoursAheadFor, journeyRequest } from "./journeys";
import { flushTraces } from "./langfuse";
import { searchPlaces } from "./prim";
import { findRoutes, toTimeQuery } from "./transit";

const mistral = createMistral({
	apiKey: ENV.MISTRAL_API_KEY,
});

export const app = new Hono()
	.use(logger())
	.get("/health", (c) => c.json({ status: "ok" }))
	.get("/health/clickhouse", async (c) =>
		(await isClickHouseReachable())
			? c.json({ status: "ok" }, 200)
			: c.json({ status: "error" }, 503),
	)
	.get("/health/ingest", async (c) => {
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
	})
	.get("/places", async (c) => {
		const q = (c.req.query("q") ?? "").trim();
		if (q.length < 2) {
			return c.json({ error: "query_too_short" }, 400);
		}
		if (!ENV.PRIM_API_KEY) {
			return c.json({ error: "places_unavailable" }, 503);
		}
		return c.json({ places: await searchPlaces(q, ENV.PRIM_API_KEY) }, 200);
	})
	.get("/routes", async (c) => {
		const from = c.req.query("from");
		const to = c.req.query("to");
		if (!from || !to) {
			return c.json({ error: "invalid_place" as const }, 400);
		}
		const time = toTimeQuery(c.req.query("departAt"), c.req.query("arriveBy"));
		if (!time) {
			return c.json({ error: "invalid_time" as const }, 400);
		}
		if (!ENV.PRIM_API_KEY) {
			return c.json({ error: "routes_unavailable" as const }, 503);
		}
		const routes = await findRoutes(
			from,
			to,
			time,
			ENV.PRIM_API_KEY,
			DEMO_ROUTES,
		);
		return c.json({ routes }, 200);
	})
	.get("/elevators", async (c) =>
		c.json({ elevators: await listElevators(new Date()) }, 200),
	)
	.get("/elevators/:id", async (c) => {
		const elevator = await findElevator(c.req.param("id"), new Date());
		return elevator
			? c.json(elevator, 200)
			: c.json({ error: "elevator_not_found" as const }, 404);
	})
	.get("/elevators/:id/forecast", async (c) => {
		const id = c.req.param("id");
		const now = new Date();
		const at = new Date(c.req.query("at") ?? now);
		if (!isWithinNext24Hours(at, now)) {
			return c.json({ error: "at_out_of_range" as const }, 400);
		}
		const run = await findLatestRun(id);
		if (!run) return c.json({ error: "forecast_not_found" as const }, 404);
		const forecast = toForecast(id, run, at);
		return forecast
			? c.json(forecast, 200)
			: c.json({ error: "at_out_of_range" as const }, 400);
	})
	.post("/journeys/risk", async (c) => {
		const parsed = journeyRequest.safeParse(
			await c.req.json().catch(() => undefined),
		);
		if (!parsed.success) {
			return c.json({ error: "invalid_request" as const }, 400);
		}
		const now = new Date();
		const at = new Date(parsed.data.at);
		const hoursAhead = hoursAheadFor(at, now);
		if (hoursAhead === undefined) {
			return c.json({ error: "at_out_of_range" as const }, 400);
		}
		try {
			const ids = [...new Set(parsed.data.elevatorIds)];
			return c.json(await assessJourney(ids, at, now, hoursAhead), 200);
		} catch (error) {
			console.error("Journey risk failed", error);
			return c.json({ error: "forecast_unavailable" as const }, 502);
		}
	})
	.post("/ai", async (c) => {
		const body = await c.req.json();
		const uiMessages = body.messages || [];
		const messages = await convertToModelMessages(uiMessages);
		const result = propagateAttributes({ traceName: "mira-agent" }, () =>
			streamText({
				model: mistral(MODEL_ID),
				system: SYSTEM_PROMPT,
				messages,
				tools,
				stopWhen: isStepCount(5),
				telemetry: { functionId: "mira-agent" },
			}),
		);
		c.executionCtx.waitUntil(
			Promise.resolve(result.finishReason).then(flushTraces, flushTraces),
		);

		return createUIMessageStreamResponse({
			stream: toUIMessageStream({ stream: result.stream }),
		});
	})
	.get("/", (c) => c.text("OK"));

export type AppType = typeof app;
