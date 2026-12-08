import { createUIMessageStreamResponse, toUIMessageStream } from "ai";
import { Hono } from "hono";

import { flushTraces } from "../lib/langfuse";
import { runAgent } from "./agent";
import {
	type JourneyResolution,
	type ResolvedJourney,
	resolveJourneyContext,
} from "./journey-context";

export const agentRoutes = new Hono().post("/ai", async (c) => {
	const body = await c.req.json().catch(() => undefined);
	if (typeof body !== "object" || body === null) {
		return c.json({ error: "invalid_request" as const }, 400);
	}
	let journey: ResolvedJourney | undefined;
	if (body.journeyContext !== undefined) {
		let resolution: JourneyResolution;
		try {
			resolution = await resolveJourneyContext(body.journeyContext, new Date());
		} catch (error) {
			console.error("Journey context resolution failed", error);
			return c.json({ error: "status_unavailable" as const }, 502);
		}
		if (!resolution.ok) {
			return c.json({ error: "invalid_journey_context" as const }, 400);
		}
		journey = resolution.journey;
	}
	const result = await runAgent(body.messages || [], journey);
	c.executionCtx.waitUntil(
		Promise.resolve(result.finishReason).then(flushTraces, flushTraces),
	);

	return createUIMessageStreamResponse({
		stream: toUIMessageStream({ stream: result.stream }),
	});
});
