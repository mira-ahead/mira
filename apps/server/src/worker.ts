import { Hono } from "hono";

import { app } from "./index";
import { collect, PARIS_HOURS, parisHour } from "./ingest/ingest";

// The API is served under /api, the other paths belong to the web assets.
const api = new Hono().route("/api", app);

export default {
	fetch: api.fetch,
	async scheduled(controller) {
		if (!PARIS_HOURS.has(parisHour(controller.scheduledTime))) return;
		await collect();
	},
} satisfies ExportedHandler;
