import { z } from "zod";

import { clickhouse } from "./clickhouse";
import { ENV } from "./env.server";
import { type ForecastLabel, startOfHour, toLabel } from "./forecasts";

const HOUR_S = 3600;
const HISTORY_DAYS = 14;
const STALE_HOURS = 24;
const MAX_HOURS_AHEAD = 48;
const TIMESTRAL_TIMEOUT_MS = 60_000;

export const journeyRequest = z.object({
	elevatorIds: z.array(z.string().min(1)).min(1).max(20),
	at: z.string().min(1),
});

export type Reading = { id: string; ts: number; status: string };
export type Series = { id: string; series: number[] };
export type Band = { low: number; median: number; high: number };

export type JourneyRisk = {
	source: "live";
	computedAt: string;
	at: string;
	hoursAhead: number;
	elevators: (Band & { id: string; label: ForecastLabel })[];
	unverified: string[];
	journey: Band | null;
	label: ForecastLabel | "unverified";
};

const round = (value: number): number => Math.round(value * 10000) / 10000;

const rounded = (band: Band): Band => ({
	low: round(band.low),
	median: round(band.median),
	high: round(band.high),
});

export const horizonFor = (at: Date, now: Date): number | undefined => {
	const hours =
		(startOfHour(at).getTime() - startOfHour(now).getTime()) / (HOUR_S * 1000);
	return Number.isInteger(hours) && hours >= 1 && hours <= MAX_HOURS_AHEAD
		? hours
		: undefined;
};

export const buildSeries = (readings: Reading[], nowTs: number): Series[] => {
	const lastHour = Math.floor(nowTs / HOUR_S);
	const byElevator = new Map<string, Map<number, number>>();
	for (const reading of readings) {
		if (reading.status === "unknown") continue;
		const hours = byElevator.get(reading.id) ?? new Map<number, number>();
		hours.set(
			Math.floor(reading.ts / HOUR_S),
			reading.status === "available" ? 1 : 0,
		);
		byElevator.set(reading.id, hours);
	}

	const result: Series[] = [];
	for (const [id, hours] of byElevator) {
		const known = [...hours.keys()];
		const first = Math.min(...known);
		const last = Math.max(...known);
		if (lastHour - last > STALE_HOURS) continue;
		const series: number[] = [];
		let value = hours.get(first) ?? 0;
		for (let hour = first; hour <= lastHour; hour++) {
			value = hours.get(hour) ?? value;
			series.push(value);
		}
		result.push({ id, series });
	}
	return result;
};

export const combine = (bands: Band[]): Band =>
	bands.reduce(
		(total, band) => ({
			low: total.low * band.low,
			median: total.median * band.median,
			high: total.high * band.high,
		}),
		{ low: 1, median: 1, high: 1 },
	);

export const readReadings = async (
	ids: string[],
	nowTs: number,
): Promise<Reading[]> => {
	const since = (Math.floor(nowTs / HOUR_S) - HISTORY_DAYS * 24) * HOUR_S;
	const result = await clickhouse.query({
		query: `
			SELECT elevator_id AS id, toUnixTimestamp(fetched_at) AS ts, status
			FROM elevator_readings
			WHERE elevator_id IN {ids:Array(String)}
				AND fetched_at >= toDateTime({since:UInt32})
				AND status != 'unknown'
			ORDER BY elevator_id, ts
		`,
		query_params: { ids, since },
		format: "JSONEachRow",
	});
	return result.json<Reading>();
};

const timestralResponse = z.object({
	items: z.array(
		z.object({
			id: z.string(),
			low: z.array(z.number()),
			median: z.array(z.number()),
			high: z.array(z.number()),
		}),
	),
});

export const forecastLive = async (
	series: Series[],
	horizon: number,
): Promise<Map<string, Band>> => {
	const response = await fetch(`${ENV.FORECAST_URL}/forecast`, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${ENV.FORECAST_TOKEN}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify({ items: series, horizon }),
		signal: AbortSignal.timeout(TIMESTRAL_TIMEOUT_MS),
	});
	if (!response.ok) throw new Error(`timestral_${response.status}`);
	const { items } = timestralResponse.parse(await response.json());

	const bands = new Map<string, Band>();
	for (const item of items) {
		const low = item.low[horizon - 1];
		const median = item.median[horizon - 1];
		const high = item.high[horizon - 1];
		if (low === undefined || median === undefined || high === undefined) {
			continue;
		}
		bands.set(item.id, { low, median, high });
	}
	return bands;
};

export const assessJourney = async (
	elevatorIds: string[],
	at: Date,
	now: Date,
	horizon: number,
): Promise<JourneyRisk> => {
	const nowTs = Math.floor(now.getTime() / 1000);
	const series = buildSeries(await readReadings(elevatorIds, nowTs), nowTs);
	const bands =
		series.length > 0
			? await forecastLive(series, horizon)
			: new Map<string, Band>();

	const elevators: JourneyRisk["elevators"] = [];
	const unverified: string[] = [];
	for (const id of elevatorIds) {
		const band = bands.get(id);
		if (band) {
			elevators.push({ id, ...rounded(band), label: toLabel(band.median) });
		} else {
			unverified.push(id);
		}
	}

	const journey = elevators.length > 0 ? rounded(combine(elevators)) : null;
	return {
		source: "live",
		computedAt: now.toISOString(),
		at: at.toISOString(),
		hoursAhead: horizon,
		elevators,
		unverified,
		journey,
		label:
			journey === null || unverified.length > 0
				? "unverified"
				: toLabel(journey.median),
	};
};
