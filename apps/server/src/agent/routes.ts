import { createUIMessageStreamResponse, toUIMessageStream } from "ai";
import { Hono } from "hono";

import { flushTraces } from "../lib/langfuse";
import { runAgent } from "./agent";

export const agentRoutes = new Hono().post("/ai", async (c) => {
	const body = await c.req.json();
	const result = await runAgent(body.messages || []);
	c.executionCtx.waitUntil(
		Promise.resolve(result.finishReason).then(flushTraces, flushTraces),
	);

	return createUIMessageStreamResponse({
		stream: toUIMessageStream({ stream: result.stream }),
	});
});
