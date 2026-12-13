import { Hono } from "hono";

import { alerts } from "./alerts/device";
import { app } from "./index";
import { collect, PARIS_HOURS, parisHour } from "./ingest/ingest";

export { JourneyAlerts } from "./alerts/device";

// The API is served under /api, the other paths belong to the web assets.
const api = new Hono().route("/", alerts).route("/api", app);

export default {
	fetch: api.fetch,
	async scheduled(controller) {
		if (!PARIS_HOURS.has(parisHour(controller.scheduledTime))) return;
		await collect();
	},
} satisfies ExportedHandler;
