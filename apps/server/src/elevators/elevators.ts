import { clickhouse } from "../lib/clickhouse";
import stationLinesJson from "./station-lines.json";

const STALE_AFTER_MS = 24 * 60 * 60 * 1000;

export type ElevatorState = "working" | "out_of_service" | "no_recent_data";

export type Line = {
	id: string;
	mode: "metro" | "rer" | "train" | "tram";
	code: string;
	color: string;
	textColor: string;
};

export type Elevator = {
	id: string;
	stationId: string;
	stationName: string;
	situation: string;
	direction: string;
	location: { lat: number; lon: number };
	lines: Line[];
	state: ElevatorState;
	reason: string | null;
	stateSince: string | null;
	reportedAt: string;
};

type ElevatorRow = {
	id: string;
	station_id: string;
	station_name: string;
	situation: string;
	direction: string;
	lat: number;
	lon: number;
	status: string;
	reason: string | null;
	state_since: number | null;
	reported_at: number;
};

const SELECT_ELEVATORS = `
	SELECT
		elevator_id AS id,
		station_id,
		station_name,
		situation,
		direction,
		lat,
		lon,
		status,
		reason,
		toUnixTimestamp(state_updated_at) AS state_since,
		toUnixTimestamp(fetched_at) AS reported_at
	FROM elevators
`;

export const toState = (
	status: string,
	reportedAt: Date,
	now: Date,
): ElevatorState => {
	if (now.getTime() - reportedAt.getTime() > STALE_AFTER_MS) {
		return "no_recent_data";
	}
	if (status === "available") return "working";
	if (status === "notavailable") return "out_of_service";
	return "no_recent_data";
};

// The elevator feed has no line id: scripts/build-station-lines.mjs builds this.
const stationLines = stationLinesJson as {
	lines: Record<string, Omit<Line, "id">>;
	stations: Record<string, string[] | undefined>;
};

const linesOf = (stationId: string): Line[] =>
	// hasOwn: a stationId like "constructor" must not reach Object.prototype.
	(Object.hasOwn(stationLines.stations, stationId)
		? (stationLines.stations[stationId] ?? [])
		: []
	).flatMap((id) => {
		const line = stationLines.lines[id];
		return line ? [{ id, ...line }] : [];
	});

const toElevator = (row: ElevatorRow, now: Date): Elevator => {
	const reportedAt = new Date(row.reported_at * 1000);
	return {
		id: row.id,
		stationId: row.station_id,
		stationName: row.station_name,
		situation: row.situation,
		direction: row.direction,
		location: { lat: row.lat, lon: row.lon },
		lines: linesOf(row.station_id),
		state: toState(row.status, reportedAt, now),
		reason: row.reason === "/" ? null : row.reason,
		stateSince:
			row.state_since === null
				? null
				: new Date(row.state_since * 1000).toISOString(),
		reportedAt: reportedAt.toISOString(),
	};
};

export const listElevators = async (now: Date): Promise<Elevator[]> => {
	const result = await clickhouse.query({
		query: `${SELECT_ELEVATORS} ORDER BY station_name, id`,
		format: "JSONEachRow",
	});
	const rows = await result.json<ElevatorRow>();
	return rows.map((row) => toElevator(row, now));
};

const normalizeName = (name: string): string =>
	name
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, " ")
		.trim();

export const findElevatorsByStation = async (
	name: string,
	now: Date,
): Promise<Elevator[]> => {
	const wanted = normalizeName(name);
	if (!wanted) return [];
	const elevators = await listElevators(now);
	return elevators.filter((elevator) =>
		normalizeName(elevator.stationName).includes(wanted),
	);
};

export const findElevatorsByIds = async (
	ids: string[],
	now: Date,
): Promise<Elevator[]> => {
	const result = await clickhouse.query({
		query: `${SELECT_ELEVATORS} WHERE elevator_id IN {ids:Array(String)}`,
		query_params: { ids },
		format: "JSONEachRow",
	});
	const rows = await result.json<ElevatorRow>();
	return rows.map((row) => toElevator(row, now));
};

export const findElevator = async (
	id: string,
	now: Date,
): Promise<Elevator | undefined> => {
	const result = await clickhouse.query({
		query: `${SELECT_ELEVATORS} WHERE elevator_id = {id:String}`,
		query_params: { id },
		format: "JSONEachRow",
	});
	const [row] = await result.json<ElevatorRow>();
	return row ? toElevator(row, now) : undefined;
};
