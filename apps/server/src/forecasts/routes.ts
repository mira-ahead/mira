import { Hono } from "hono";

import { findLatestRun, isWithinNext24Hours, toForecast } from "./forecasts";

export const forecastsRoutes = new Hono().get(
	"/elevators/:id/forecast",
	async (c) => {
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
	},
);
