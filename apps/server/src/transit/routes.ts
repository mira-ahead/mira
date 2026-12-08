import { Hono } from "hono";

import { ENV } from "../env.server";
import { DEMO_ROUTES } from "./demo-routes";
import { searchPlaces } from "./prim";
import { findRoutes, toTimeQuery } from "./transit";

export const transitRoutes = new Hono()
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
	});
