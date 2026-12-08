import { Hono } from "hono";

import { assessJourney, hoursAheadFor, journeyRequest } from "./journeys";

export const journeysRoutes = new Hono().post("/journeys/risk", async (c) => {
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
});
