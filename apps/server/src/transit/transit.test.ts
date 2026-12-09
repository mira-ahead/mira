import { describe, expect, it } from "vitest";

import type { DemoRoute } from "./demo-routes";
import {
	buildRoutes,
	fromNavitiaDatetime,
	type NavitiaJourney,
	type NavitiaSection,
	toNavitiaDatetime,
	toTimeQuery,
} from "./transit";

const stop = (zdcid: string, name: string) => ({
	name,
	stop_point: { stop_area: { id: `stop_area:IDFM:${zdcid}` } },
});

const ride = (
	from: [string, string],
	to: [string, string],
	line: string,
	departure = "20261206T080114",
	arrival = "20261206T080401",
): NavitiaSection => ({
	type: "public_transport",
	duration: 167,
	departure_date_time: departure,
	arrival_date_time: arrival,
	from: stop(...from),
	to: stop(...to),
	display_informations: { code: line },
});

const walk = (overrides: Partial<NavitiaSection> = {}): NavitiaSection => ({
	type: "street_network",
	duration: 90,
	departure_date_time: "20261206T080000",
	arrival_date_time: "20261206T080130",
	from: { name: "9 Rue des Halles (Paris)" },
	to: stop("71264", "Châtelet (Paris)"),
	path: [{ instruction: "Accédez à Châtelet (Paris) via pl. Ste-Opportune." }],
	...overrides,
});

const journey = (sections: NavitiaSection[]): NavitiaJourney => ({
	departure_date_time: "20261206T080000",
	arrival_date_time: "20261206T080401",
	duration: 241,
	sections,
});

const chatelet: [string, string] = ["71264", "Châtelet (Paris)"];
const gareDeLyon: [string, string] = ["73626", "Gare de Lyon (Paris)"];
const m14 = journey([walk(), ride(chatelet, gareDeLyon, "14")]);

const lift = (id: string, description = "") => ({ id, description });

const stationElevators = new Map([
	["71264", [lift("chatelet-1"), lift("chatelet-2")]],
	["73626", [lift("gdl-1"), lift("gdl-2"), lift("gdl-3")]],
]);

describe("buildRoutes", () => {
	it("lists the elevators of the stations where the route boards and gets off", () => {
		const [route] = buildRoutes([m14], stationElevators, []);

		expect(route).toMatchObject({
			id: "14-20261206T080000",
			departAt: "2026-12-06T07:00:00.000Z",
			arriveAt: "2026-12-06T07:04:01.000Z",
			durationMin: 4,
			elevators: ["chatelet-1", "chatelet-2", "gdl-1", "gdl-2", "gdl-3"],
		});
		expect(route?.steps.map((step) => step.type)).toEqual(["walk", "ride"]);
		expect(route?.steps[1]).toMatchObject({
			line: "14",
			from: "Châtelet (Paris)",
		});
	});

	it("keeps the station elevators that mention the line, or all of them when none does", () => {
		const elevators = new Map([
			["71264", [lift("chatelet-1"), lift("chatelet-2")]],
			[
				"73626",
				[
					lift("gdl-m14", "Quais de la ligne 14"),
					lift("gdl-rer", "Ligne RER A - Ligne M14"),
					lift("gdl-m4", "Ligne M4 direction Porte de Clignancourt"),
					lift("gdl-hall", "Hall 2 (droite - voie 17 et 19)"),
				],
			],
		]);

		const [route] = buildRoutes([m14], elevators, []);

		expect(route?.elevators).toEqual([
			"chatelet-1",
			"chatelet-2",
			"gdl-m14",
			"gdl-rer",
		]);
	});

	it("drops a route whose walk says stairs", () => {
		const withStairs = journey([
			ride(chatelet, gareDeLyon, "14"),
			walk({
				path: [{ instruction: "Prenez les escaliers. Continuez sur 9 m." }],
			}),
		]);

		expect(buildRoutes([withStairs, m14], stationElevators, [])).toHaveLength(
			1,
		);
	});

	it("drops a route through a stairs or escalator pathway", () => {
		const stairs = journey([
			walk({ vias: [{ pathway_mode: 2 }] }),
			ride(chatelet, gareDeLyon, "14"),
		]);
		const escalator = journey([
			walk({ vias: [{ pathway_mode: 4 }] }),
			ride(chatelet, gareDeLyon, "14"),
		]);

		expect(buildRoutes([stairs, escalator], stationElevators, [])).toEqual([]);
	});

	it("names the mode of each ride", () => {
		const bus = journey([
			walk(),
			{
				...ride(chatelet, gareDeLyon, "91"),
				display_informations: { code: "91", commercial_mode: "Bus" },
			},
		]);
		const metro = journey([
			walk(),
			{
				...ride(chatelet, gareDeLyon, "14"),
				display_informations: { code: "14", commercial_mode: "Métro" },
			},
		]);
		const [busRoute, metroRoute] = buildRoutes(
			[bus, metro],
			stationElevators,
			[],
		);
		expect(busRoute?.steps.find((step) => step.type === "ride")?.mode).toBe(
			"bus",
		);
		expect(metroRoute?.steps.find((step) => step.type === "ride")?.mode).toBe(
			"metro",
		);
	});

	it("treats a bus-only route as needing no elevator", () => {
		const bus = journey([
			walk(),
			{
				...ride(chatelet, gareDeLyon, "91"),
				display_informations: { code: "91", commercial_mode: "Bus" },
			},
		]);
		const [route] = buildRoutes([bus], stationElevators, []);
		expect(route?.elevatorFree).toBe(true);
		expect(route?.elevators).toEqual([]);
	});

	it("keeps a mixed bus and metro route unverified", () => {
		const mixed = journey([
			walk(),
			{
				...ride(chatelet, gareDeLyon, "91"),
				display_informations: { code: "91", commercial_mode: "Bus" },
			},
			ride(gareDeLyon, chatelet, "14"),
		]);
		const [route] = buildRoutes([mixed], stationElevators, []);
		expect(route?.elevatorFree).toBeUndefined();
	});

	it("drops a walk-only route", () => {
		expect(buildRoutes([journey([walk()])], stationElevators, [])).toEqual([]);
	});

	it("uses the exact elevators of a demo route, one step per passage", () => {
		const demo: DemoRoute = {
			stations: ["71264", "73626"],
			lines: ["14"],
			passages: [
				{ stationId: "71264", elevatorIds: ["chatelet-1"] },
				{ stationId: "73626", elevatorIds: ["gdl-2"] },
				{ stationId: "73626", elevatorIds: ["gdl-twin-a", "gdl-twin-b"] },
			],
		};

		const [route] = buildRoutes([m14], stationElevators, [demo]);

		expect(route?.elevators).toEqual([
			"chatelet-1",
			"gdl-2",
			"gdl-twin-a",
			"gdl-twin-b",
		]);
		expect(route?.steps.map((step) => [step.type, step.elevatorId])).toEqual([
			["walk", undefined],
			["elevator", "chatelet-1"],
			["ride", undefined],
			["elevator", "gdl-2"],
			["elevator", "gdl-twin-a"],
		]);
		expect(route?.steps[3]?.at).toBe("2026-12-06T07:04:01.000Z");
	});

	it("counts an exit elevator only when the route leaves through its access", () => {
		const exit = "access_point:IDFM:StopPlaceEntrance:50148653";
		const demo: DemoRoute = {
			stations: ["71264", "73626"],
			lines: ["14"],
			passages: [
				{ stationId: "73626", elevatorIds: ["gdl-2"] },
				{ stationId: "73626", elevatorIds: ["gdl-exit"], via: exit },
			],
		};
		const toStreet = journey([
			ride(chatelet, gareDeLyon, "14"),
			walk({
				from: stop(...gareDeLyon),
				to: { name: "96 Allée de Bercy (Paris)" },
				vias: [{ id: exit, pathway_mode: 1 }],
			}),
		]);

		const [street] = buildRoutes([toStreet], stationElevators, [demo]);
		const [station] = buildRoutes([m14], stationElevators, [demo]);

		expect(street?.elevators).toEqual(["gdl-2", "gdl-exit"]);
		expect(station?.elevators).toEqual(["gdl-2"]);
	});

	it("keeps the station rule for a route that matches no demo route", () => {
		const demo: DemoRoute = {
			stations: ["71264", "73626"],
			lines: ["A"],
			passages: [{ stationId: "71264", elevatorIds: ["chatelet-1"] }],
		};

		const [route] = buildRoutes([m14], stationElevators, [demo]);

		expect(route?.elevators).toHaveLength(5);
		expect(route?.steps.some((step) => step.type === "elevator")).toBe(false);
	});
});

describe("Navitia datetimes", () => {
	it("reads Paris local time in winter and summer", () => {
		expect(fromNavitiaDatetime("20261206T080114")).toBe(
			"2026-12-06T07:01:14.000Z",
		);
		expect(fromNavitiaDatetime("20260706T080000")).toBe(
			"2026-07-06T06:00:00.000Z",
		);
	});

	it("writes Paris local time", () => {
		expect(toNavitiaDatetime(new Date("2026-12-06T07:00:00Z"))).toBe(
			"20261206T080000",
		);
		expect(toNavitiaDatetime(new Date("2026-07-06T06:00:00Z"))).toBe(
			"20260706T080000",
		);
	});
});

describe("toTimeQuery", () => {
	it("needs exactly one valid time", () => {
		expect(toTimeQuery("2026-12-06T08:00:00+01:00", undefined)).toEqual({
			departAt: new Date("2026-12-06T07:00:00Z"),
		});
		expect(toTimeQuery(undefined, "2026-12-06T09:00:00Z")).toEqual({
			arriveBy: new Date("2026-12-06T09:00:00Z"),
		});
		expect(toTimeQuery(undefined, undefined)).toBeUndefined();
		expect(
			toTimeQuery("2026-12-06T08:00:00Z", "2026-12-06T09:00:00Z"),
		).toBeUndefined();
		expect(toTimeQuery("tomorrow", undefined)).toBeUndefined();
	});
});
