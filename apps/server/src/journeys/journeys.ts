import { z } from "zod";
import {
	type ForecastLabel,
	startOfHour,
	toLabel,
} from "../forecasts/forecasts";
import { clickhouse } from "../lib/clickhouse";

const HOUR_MS = 60 * 60 * 1000;
const MAX_HOURS_AHEAD = 24;
const FRESH_FORECAST_HOURS = 24;

export const journeyRequest = z.object({
	elevatorIds: z.array(z.string().min(1)).min(1).max(20),
	at: z.string().min(1),
});

export type Band = { low: number; median: number; high: number };

export type JourneyRisk = {
	source: "forecasts";
	computedAt: string;
	at: string;
	hoursAhead: number;
	elevators: (Band & { id: string; label: ForecastLabel; madeAt: string })[];
	unverified: string[];
	journey: Band | null;
	label: ForecastLabel | "unverified";
};

type ForecastRow = Band & { id: string; made_at_ts: number };

const round = (value: number): number => Math.round(value * 10000) / 10000;

const rounded = (band: Band): Band => ({
	low: round(band.low),
	median: round(band.median),
	high: round(band.high),
});

export const hoursAheadFor = (at: Date, now: Date): number | undefined => {
	const hours =
		(startOfHour(at).getTime() - startOfHour(now).getTime()) / HOUR_MS;
	return Number.isInteger(hours) && hours >= 0 && hours < MAX_HOURS_AHEAD
		? hours
		: undefined;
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

export const readForecasts = async (
	ids: string[],
	at: Date,
	now: Date,
): Promise<Map<string, Band & { madeAt: string }>> => {
	const result = await clickhouse.query({
		query: `
			SELECT elevator_id AS id, toUnixTimestamp(made_at) AS made_at_ts, low, median, high
			FROM forecasts
			WHERE elevator_id IN {ids:Array(String)}
				AND target_hour = toDateTime({hour:UInt32}, 'UTC')
				AND made_at >= toDateTime({freshSince:UInt32}, 'UTC')
			ORDER BY made_at DESC
			LIMIT 1 BY elevator_id
		`,
		query_params: {
			ids,
			hour: Math.floor(startOfHour(at).getTime() / 1000),
			freshSince: Math.floor(
				(now.getTime() - FRESH_FORECAST_HOURS * HOUR_MS) / 1000,
			),
		},
		format: "JSONEachRow",
	});
	const rows = await result.json<ForecastRow>();
	return new Map(
		rows.map((row) => [
			row.id,
			{
				low: row.low,
				median: row.median,
				high: row.high,
				madeAt: new Date(row.made_at_ts * 1000).toISOString(),
			},
		]),
	);
};

export const assessJourney = async (
	elevatorIds: string[],
	at: Date,
	now: Date,
	hoursAhead: number,
): Promise<JourneyRisk> => {
	const forecasts = await readForecasts(elevatorIds, at, now);

	const elevators: JourneyRisk["elevators"] = [];
	const unverified: string[] = [];
	for (const id of elevatorIds) {
		const forecast = forecasts.get(id);
		if (forecast) {
			elevators.push({
				id,
				...rounded(forecast),
				label: toLabel(forecast.median),
				madeAt: forecast.madeAt,
			});
		} else {
			unverified.push(id);
		}
	}

	const journey = elevators.length > 0 ? rounded(combine(elevators)) : null;
	return {
		source: "forecasts",
		computedAt: now.toISOString(),
		at: at.toISOString(),
		hoursAhead,
		elevators,
		unverified,
		journey,
		label:
			journey === null || unverified.length > 0
				? "unverified"
				: toLabel(journey.median),
	};
};
