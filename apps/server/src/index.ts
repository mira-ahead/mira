import { Hono } from "hono";
import { logger } from "hono/logger";

import { agentRoutes } from "./agent/routes";
import { elevatorsRoutes } from "./elevators/routes";
import { forecastsRoutes } from "./forecasts/routes";
import { healthRoutes } from "./health/routes";
import { ingestRoutes } from "./ingest/routes";
import { journeysRoutes } from "./journeys/routes";
import { transitRoutes } from "./transit/routes";

export const app = new Hono()
	.use(logger())
	.route("/", healthRoutes)
	.route("/", ingestRoutes)
	.route("/", transitRoutes)
	.route("/", elevatorsRoutes)
	.route("/", forecastsRoutes)
	.route("/", journeysRoutes)
	.route("/", agentRoutes);

export type AppType = typeof app;
