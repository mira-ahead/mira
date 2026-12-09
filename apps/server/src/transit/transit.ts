import { clickhouse } from "../lib/clickhouse";
import type { DemoPassage, DemoRoute } from "./demo-routes";

const PRIM_JOURNEYS_URL =
	"https://prim.iledefrance-mobilites.fr/marketplace/v2/navitia/journeys";
const PARIS = "Europe/Paris";
const STAIRS_INSTRUCTION = /escalier/i;
const STAIRS_PATHWAY_MODES = new Set([2, 4]);
const STOP_AREA_PREFIX = "stop_area:IDFM:";

export type RideMode = "bus" | "metro" | "rer" | "train" | "tram";

export type Step = {
	type: "walk" | "elevator" | "ride";
	from: string;
	to: string;
	at: string;
	line?: string;
	mode?: RideMode;
	elevatorId?: string;
};

export type Route = {
	id: string;
	departAt: string;
	arriveAt: string;
	durationMin: number;
	steps: Step[];
	elevators: string[];
	elevatorFree?: true;
};

type NavitiaPlace = {
	name?: string;
	stop_point?: { stop_area?: { id?: string } };
	stop_area?: { id?: string };
};

export type NavitiaSection = {
	type: string;
	duration: number;
	departure_date_time: string;
	arrival_date_time: string;
	from?: NavitiaPlace;
	to?: NavitiaPlace;
	display_informations?: { code?: string; commercial_mode?: string };
	path?: { instruction?: string }[];
	vias?: { id?: string; pathway_mode?: number }[];
};

export type NavitiaJourney = {
	departure_date_time: string;
	arrival_date_time: string;
	duration: number;
	sections: NavitiaSection[];
};

export type TimeQuery = { departAt: Date } | { arriveBy: Date };

export const toTimeQuery = (
	departAt: string | undefined,
	arriveBy: string | undefined,
): TimeQuery | undefined => {
	if ((departAt === undefined) === (arriveBy === undefined)) return undefined;
	const date = new Date((departAt ?? arriveBy) as string);
	if (Number.isNaN(date.getTime())) return undefined;
	return departAt === undefined ? { arriveBy: date } : { departAt: date };
};

const PARIS_FORMAT = new Intl.DateTimeFormat("en-GB", {
	timeZone: PARIS,
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
	hour: "2-digit",
	minute: "2-digit",
	second: "2-digit",
	hourCycle: "h23",
});

const parisParts = (date: Date) => {
	const parts = PARIS_FORMAT.formatToParts(date);
	const part = (type: Intl.DateTimeFormatPartTypes) =>
		parts.find((p) => p.type === type)?.value ?? "00";
	return {
		year: part("year"),
		month: part("month"),
		day: part("day"),
		hour: part("hour"),
		minute: part("minute"),
		second: part("second"),
	};
};

export const toNavitiaDatetime = (date: Date) => {
	const p = parisParts(date);
	return `${p.year}${p.month}${p.day}T${p.hour}${p.minute}${p.second}`;
};

export const fromNavitiaDatetime = (value: string) => {
	const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})$/.exec(value);
	if (!match) throw new Error(`Unexpected Navitia datetime: ${value}`);
	const n = (i: number) => Number(match[i]);
	const asUtc = Date.UTC(n(1), n(2) - 1, n(3), n(4), n(5), n(6));
	const p = parisParts(new Date(asUtc));
	const parisAsUtc = Date.UTC(
		+p.year,
		+p.month - 1,
		+p.day,
		+p.hour,
		+p.minute,
		+p.second,
	);
	return new Date(asUtc - (parisAsUtc - asUtc)).toISOString();
};

const stationOf = (place?: NavitiaPlace) => {
	const id = place?.stop_point?.stop_area?.id ?? place?.stop_area?.id ?? "";
	return id.startsWith(STOP_AREA_PREFIX)
		? id.slice(STOP_AREA_PREFIX.length)
		: "";
};

const hasStairs = (journey: NavitiaJourney) =>
	journey.sections.some(
		(section) =>
			(section.path ?? []).some((step) =>
				STAIRS_INSTRUCTION.test(step.instruction ?? ""),
			) ||
			(section.vias ?? []).some((via) =>
				STAIRS_PATHWAY_MODES.has(via.pathway_mode ?? 0),
			),
	);

const rides = (journey: NavitiaJourney) =>
	journey.sections.filter((section) => section.type === "public_transport");

// Navitia names the commercial mode in French ("Bus", "Métro", "Tramway", ...).
const modeOf = (section: NavitiaSection): RideMode | undefined => {
	const name = (section.display_informations?.commercial_mode ?? "")
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase();
	if (name.startsWith("bus") || name.includes("autocar")) return "bus";
	if (name.startsWith("metro")) return "metro";
	if (name.startsWith("tram")) return "tram";
	if (name === "rer") return "rer";
	if (name.includes("train") || name === "ter" || name === "transilien") {
		return "train";
	}
	return undefined;
};

// A bus has no elevator: a journey made of buses only depends on none.
const busOnly = (journey: NavitiaJourney) => {
	const legs = rides(journey);
	return legs.length > 0 && legs.every((leg) => modeOf(leg) === "bus");
};

export const stationsOf = (journey: NavitiaJourney) => {
	const legs = rides(journey);
	const [first] = legs;
	if (!first) return [];
	return [stationOf(first.from), ...legs.map((leg) => stationOf(leg.to))];
};

const linesOf = (journey: NavitiaJourney) =>
	rides(journey).map((leg) => leg.display_informations?.code ?? "");

const sameList = (a: string[], b: string[]) =>
	a.length === b.length && a.every((value, i) => value === b[i]);

const viasOf = (journey: NavitiaJourney) =>
	new Set(
		journey.sections.flatMap((section) =>
			(section.vias ?? []).map((via) => via.id ?? ""),
		),
	);

const passagesFor = (demo: DemoRoute, journey: NavitiaJourney) => {
	const vias = viasOf(journey);
	return demo.passages.filter(
		(passage) => passage.via === undefined || vias.has(passage.via),
	);
};

const elevatorSteps = (
	passages: DemoPassage[] | undefined,
	stationId: string,
	at: string,
): Step[] =>
	(passages ?? [])
		.filter((passage) => passage.stationId === stationId)
		.map((passage) => ({
			type: "elevator",
			from: stationId,
			to: stationId,
			at,
			elevatorId: passage.elevatorIds[0] ?? "",
		}));

const toSteps = (journey: NavitiaJourney, passages?: DemoPassage[]): Step[] => {
	const lastRide = rides(journey).at(-1);
	return journey.sections.flatMap((section): Step[] => {
		const from = section.from?.name ?? "";
		const to = section.to?.name ?? "";
		const at = fromNavitiaDatetime(section.departure_date_time);
		if (section.type === "public_transport") {
			return [
				...elevatorSteps(passages, stationOf(section.from), at),
				{
					type: "ride",
					from,
					to,
					at,
					line: section.display_informations?.code ?? "",
					...(modeOf(section) ? { mode: modeOf(section) } : {}),
				},
				...(section === lastRide
					? elevatorSteps(
							passages,
							stationOf(section.to),
							fromNavitiaDatetime(section.arrival_date_time),
						)
					: []),
			];
		}
		if (
			["street_network", "crow_fly", "transfer"].includes(section.type) &&
			section.duration > 0
		) {
			return [{ type: "walk", from, to, at }];
		}
		return [];
	});
};

export type StationElevator = { id: string; description: string };

const escapeRegExp = (value: string) =>
	value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const mentionsLine = (description: string, line: string) =>
	new RegExp(
		`(?:lignes?|line|rer|\\bm|\\bl)\\s*${escapeRegExp(line)}\\b`,
		"i",
	).test(description);

const linesAt = (journey: NavitiaJourney, station: string) =>
	rides(journey)
		.filter(
			(leg) => stationOf(leg.from) === station || stationOf(leg.to) === station,
		)
		.map((leg) => leg.display_informations?.code ?? "")
		.filter(Boolean);

const elevatorsAt = (
	journey: NavitiaJourney,
	station: string,
	stationElevators: Map<string, StationElevator[]>,
) => {
	const elevators = stationElevators.get(station) ?? [];
	const lines = linesAt(journey, station);
	const onLine = elevators.filter((elevator) =>
		lines.some((line) => mentionsLine(elevator.description, line)),
	);
	return (onLine.length > 0 ? onLine : elevators).map(
		(elevator) => elevator.id,
	);
};

export const buildRoutes = (
	journeys: NavitiaJourney[],
	stationElevators: Map<string, StationElevator[]>,
	demoRoutes: DemoRoute[],
): Route[] =>
	journeys
		.filter((journey) => rides(journey).length > 0 && !hasStairs(journey))
		.map((journey) => {
			const stations = stationsOf(journey);
			const lines = linesOf(journey);
			const demo = demoRoutes.find(
				(route) =>
					sameList(route.stations, stations) && sameList(route.lines, lines),
			);
			const passages = demo ? passagesFor(demo, journey) : undefined;
			const noElevator = busOnly(journey);
			return {
				...(passages?.length === 0 || noElevator
					? { elevatorFree: true as const }
					: {}),
				id: `${lines.join("+")}-${journey.departure_date_time}`,
				departAt: fromNavitiaDatetime(journey.departure_date_time),
				arriveAt: fromNavitiaDatetime(journey.arrival_date_time),
				durationMin: Math.round(journey.duration / 60),
				steps: toSteps(journey, passages),
				elevators: noElevator
					? []
					: passages
						? passages.flatMap((passage) => passage.elevatorIds)
						: [
								...new Set(
									stations.flatMap((station) =>
										elevatorsAt(journey, station, stationElevators),
									),
								),
							],
			};
		});

export const fetchJourneys = async (
	from: string,
	to: string,
	time: TimeQuery,
	apiKey: string,
): Promise<NavitiaJourney[]> => {
	const url = new URL(PRIM_JOURNEYS_URL);
	url.searchParams.set("from", from);
	url.searchParams.set("to", to);
	url.searchParams.set(
		"datetime",
		toNavitiaDatetime("departAt" in time ? time.departAt : time.arriveBy),
	);
	url.searchParams.set(
		"datetime_represents",
		"departAt" in time ? "departure" : "arrival",
	);
	url.searchParams.set("wheelchair", "true");
	url.searchParams.set("traveler_type", "wheelchair");
	url.searchParams.set("count", "5");
	url.searchParams.set("depth", "3");
	const res = await fetch(url, { headers: { apiKey } });
	const body = (await res.json()) as {
		journeys?: NavitiaJourney[];
		error?: { id?: string };
	};
	if (body.error?.id === "no_solution") return [];
	if (!res.ok) {
		throw new Error(`PRIM journeys failed with ${res.status}`);
	}
	return body.journeys ?? [];
};

export const elevatorsByStation = async (stationIds: string[]) => {
	const result = await clickhouse.query({
		query: `
			SELECT station_id, elevator_id AS id, concat(situation, ' ', direction) AS description
			FROM elevators
			WHERE station_id IN {ids:Array(String)}
			ORDER BY station_id, elevator_id
		`,
		query_params: { ids: stationIds },
		format: "JSONEachRow",
	});
	const rows = await result.json<StationElevator & { station_id: string }>();
	const byStation = new Map<string, StationElevator[]>();
	for (const { station_id, id, description } of rows) {
		byStation.set(station_id, [
			...(byStation.get(station_id) ?? []),
			{ id, description },
		]);
	}
	return byStation;
};

export const findRoutes = async (
	from: string,
	to: string,
	time: TimeQuery,
	apiKey: string,
	demoRoutes: DemoRoute[],
): Promise<Route[]> => {
	const journeys = await fetchJourneys(from, to, time, apiKey);
	const stations = [...new Set(journeys.flatMap(stationsOf))].filter(Boolean);
	const stationElevators =
		stations.length > 0 ? await elevatorsByStation(stations) : new Map();
	return buildRoutes(journeys, stationElevators, demoRoutes);
};
