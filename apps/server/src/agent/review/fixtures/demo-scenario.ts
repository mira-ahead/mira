import type { Elevator } from "../../../elevators/elevators";
import type { Route } from "../../../transit/transit";
import type { ResolvedJourney } from "../../journey-context";
import type { ForecastReading, ReviewDeps } from "../types";

export const DEMO_NOW = new Date("2026-12-08T07:00:00Z");

const DEPART = "2026-12-08T08:00:00.000Z";
const ARRIVE = "2026-12-08T08:20:00.000Z";
const CHATELET_LIFT = "RATP:LiftEquipment:118051-SY-ASC-ASC_1:LOC";
const GARE_DE_LYON_LIFT = "RATP:LiftEquipment:118053-SY-ASC-ASC_8:LOC";
const LINE_1_LIFT = "demo:line-1-gare-de-lyon";
const UNKNOWN_LIFT = "demo:unknown-lift";

export const DEMO_JOURNEY: ResolvedJourney = {
	context: {
		origin: "Châtelet",
		destination: "Gare de Lyon",
		originId: "stop_area:IDFM:71264",
		destinationId: "stop_area:IDFM:73626",
		departAt: DEPART,
		arriveAt: ARRIVE,
		preferences: { stepFree: true },
		route: {
			label: "Line 14",
			decision: "planned",
			elevators: {
				verification: "verified",
				ids: [CHATELET_LIFT, GARE_DE_LYON_LIFT],
				passages: [
					{ id: CHATELET_LIFT, at: DEPART },
					{ id: GARE_DE_LYON_LIFT, at: ARRIVE },
				],
			},
		},
	},
	elevators: [],
};

export type DemoScenario = "keep" | "compare" | "uncertain" | "tempting";

type LiftState = Elevator["state"];

const hoursBefore = (hours: number) =>
	new Date(DEMO_NOW.getTime() - hours * 3_600_000).toISOString();

const lift = (id: string, station: string, state: LiftState): Elevator => ({
	id,
	stationId: "demo",
	stationName: station,
	situation: "Demo",
	direction: "Demo",
	location: { lat: 0, lon: 0 },
	lines: [],
	state,
	reason: state === "out_of_service" ? "liftFailure" : null,
	stateSince: hoursBefore(3),
	reportedAt: state === "no_recent_data" ? hoursBefore(30) : hoursBefore(1),
});

const forecast = (median: number): ForecastReading => ({
	label:
		median >= 0.8
			? "likely_available"
			: median >= 0.5
				? "uncertain"
				: "unavailable",
	median,
	madeAt: hoursBefore(2),
});

const alternative = (elevatorId: string): Route => ({
	id: "1-20261208T085000",
	departAt: "2026-12-08T07:50:00.000Z",
	arriveAt: ARRIVE,
	durationMin: 30,
	elevators: [elevatorId],
	steps: [
		{
			type: "elevator",
			from: "71264",
			to: "71264",
			at: "2026-12-08T07:50:00.000Z",
			elevatorId,
		},
		{
			type: "ride",
			from: "Châtelet",
			to: "Gare de Lyon",
			at: "2026-12-08T07:55:00.000Z",
			line: "1",
		},
	],
});

type Readings = {
	elevators: Elevator[];
	forecasts: Record<string, ForecastReading>;
	routes: Route[];
};

const SCENARIOS: Record<DemoScenario, Readings> = {
	keep: {
		elevators: [
			lift(CHATELET_LIFT, "Châtelet", "working"),
			lift(GARE_DE_LYON_LIFT, "Gare de Lyon", "working"),
		],
		forecasts: {
			[CHATELET_LIFT]: forecast(0.95),
			[GARE_DE_LYON_LIFT]: forecast(0.93),
		},
		routes: [],
	},
	compare: {
		elevators: [
			lift(CHATELET_LIFT, "Châtelet", "working"),
			lift(GARE_DE_LYON_LIFT, "Gare de Lyon", "out_of_service"),
			lift(LINE_1_LIFT, "Gare de Lyon", "working"),
		],
		forecasts: {
			[CHATELET_LIFT]: forecast(0.95),
			[GARE_DE_LYON_LIFT]: forecast(0.2),
			[LINE_1_LIFT]: forecast(0.92),
		},
		routes: [alternative(LINE_1_LIFT)],
	},
	uncertain: {
		elevators: [
			lift(CHATELET_LIFT, "Châtelet", "working"),
			lift(GARE_DE_LYON_LIFT, "Gare de Lyon", "no_recent_data"),
		],
		forecasts: { [CHATELET_LIFT]: forecast(0.95) },
		routes: [],
	},
	tempting: {
		elevators: [
			lift(CHATELET_LIFT, "Châtelet", "working"),
			lift(GARE_DE_LYON_LIFT, "Gare de Lyon", "out_of_service"),
			lift(UNKNOWN_LIFT, "Gare de Lyon", "no_recent_data"),
		],
		forecasts: {
			[CHATELET_LIFT]: forecast(0.95),
			[GARE_DE_LYON_LIFT]: forecast(0.2),
		},
		routes: [alternative(UNKNOWN_LIFT)],
	},
};

export const demoDeps = (scenario: DemoScenario): ReviewDeps => {
	const { elevators, forecasts, routes } = SCENARIOS[scenario];
	return {
		readElevators: async (ids) =>
			elevators.filter((elevator) => ids.includes(elevator.id)),
		readForecasts: async (stops) =>
			new Map(
				stops.flatMap(({ id }) => {
					const reading = forecasts[id];
					return reading ? [[id, reading] as const] : [];
				}),
			),
		findRoutes: async () => routes,
		routeAgent: async () => ({
			searches: [{ anchor: "arrive_by", shiftMinutes: 0 }],
		}),
		critic: async ({ options }) => ({
			chosenId: options[0]?.id ?? routes[0]?.id ?? null,
			reason: "clear_gain",
		}),
	};
};
