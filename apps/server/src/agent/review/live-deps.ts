import { findElevatorsByIds } from "../../elevators/elevators";
import { ENV } from "../../env.server";
import { toLabel } from "../../forecasts/forecasts";
import { hoursAheadFor, readForecasts } from "../../journeys/journeys";
import { DEMO_ROUTES } from "../../transit/demo-routes";
import { findRoutes } from "../../transit/transit";
import { critic, routeAgent } from "./agents";
import type { ForecastReading, ReviewDeps } from "./types";

export const readForecastsAtPassages = async (
	stops: { id: string; at: string }[],
	now: Date,
): Promise<Map<string, ForecastReading>> => {
	const byHour = new Map<number, { at: Date; ids: string[] }>();
	for (const { id, at } of stops) {
		const date = new Date(at);
		if (hoursAheadFor(date, now) === undefined) continue;
		const hour = Math.floor(date.getTime() / 3_600_000);
		const group = byHour.get(hour) ?? { at: date, ids: [] };
		group.ids.push(id);
		byHour.set(hour, group);
	}
	const readings = new Map<string, ForecastReading>();
	const groups = await Promise.all(
		[...byHour.values()].map(({ at, ids }) => readForecasts(ids, at, now)),
	);
	for (const forecasts of groups) {
		for (const [id, forecast] of forecasts) {
			readings.set(id, {
				label: toLabel(forecast.median),
				median: forecast.median,
				madeAt: forecast.madeAt,
			});
		}
	}
	return readings;
};

export const liveDeps: ReviewDeps = {
	readElevators: findElevatorsByIds,
	readForecasts: readForecastsAtPassages,
	findRoutes: async (originId, destinationId, time) => {
		if (!ENV.PRIM_API_KEY) throw new Error("PRIM_API_KEY is missing");
		return findRoutes(
			originId,
			destinationId,
			time,
			ENV.PRIM_API_KEY,
			DEMO_ROUTES,
		);
	},
	routeAgent,
	critic,
};
