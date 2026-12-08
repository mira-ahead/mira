import { clickhouse } from "../lib/clickhouse";

const HOUR_MS = 60 * 60 * 1000;
const WINDOW_MS = 24 * HOUR_MS;

export type ForecastLabel = "likely_available" | "uncertain" | "unavailable";

export type ForecastHour = {
	hour: string;
	low: number;
	median: number;
	high: number;
};

export type ForecastRun = {
	madeAt: string;
	hours: ForecastHour[];
};

export type Forecast = {
	elevatorId: string;
	madeAt: string;
	at: string;
	low: number;
	median: number;
	high: number;
	label: ForecastLabel;
	hours: ForecastHour[];
};

type ForecastRow = {
	made_at_ts: number;
	hour_ts: number;
	low: number;
	median: number;
	high: number;
};

const SELECT_LATEST_RUN = `
	SELECT
		toUnixTimestamp(made_at) AS made_at_ts,
		toUnixTimestamp(target_hour) AS hour_ts,
		low,
		median,
		high
	FROM forecasts
	WHERE elevator_id = {id:String}
		AND made_at = (
			SELECT max(made_at) FROM forecasts WHERE elevator_id = {id:String}
		)
	ORDER BY target_hour
`;

export const toLabel = (median: number): ForecastLabel => {
	if (median >= 0.8) return "likely_available";
	if (median >= 0.5) return "uncertain";
	return "unavailable";
};

export const startOfHour = (date: Date): Date =>
	new Date(Math.floor(date.getTime() / HOUR_MS) * HOUR_MS);

export const isWithinNext24Hours = (at: Date, now: Date): boolean =>
	at.getTime() >= startOfHour(now).getTime() &&
	at.getTime() < now.getTime() + WINDOW_MS;

const round = (value: number): number => Math.round(value * 10000) / 10000;

export const findLatestRun = async (
	id: string,
): Promise<ForecastRun | undefined> => {
	const result = await clickhouse.query({
		query: SELECT_LATEST_RUN,
		query_params: { id },
		format: "JSONEachRow",
	});
	const rows = await result.json<ForecastRow>();
	const [first] = rows;
	if (!first) return undefined;
	return {
		madeAt: new Date(first.made_at_ts * 1000).toISOString(),
		hours: rows.map((row) => ({
			hour: new Date(row.hour_ts * 1000).toISOString(),
			low: round(row.low),
			median: round(row.median),
			high: round(row.high),
		})),
	};
};

export const toForecast = (
	elevatorId: string,
	run: ForecastRun,
	at: Date,
): Forecast | undefined => {
	const target = startOfHour(at).getTime();
	const current = run.hours.find(
		(hour) => new Date(hour.hour).getTime() === target,
	);
	if (!current) return undefined;
	return {
		elevatorId,
		madeAt: run.madeAt,
		at: at.toISOString(),
		low: current.low,
		median: current.median,
		high: current.high,
		label: toLabel(current.median),
		hours: run.hours,
	};
};
