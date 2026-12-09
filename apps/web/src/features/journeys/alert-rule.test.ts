import { describe, expect, it } from "vitest";

import {
	type ElevatorCheck,
	elevatorStops,
	freshnessOf,
	isConfirmed,
	isRisky,
	parseDismissed,
	pendingRisk,
	pickBetter,
	type Route,
	severity,
	verificationOf,
} from "./alert-rule";

const route = (
	id: string,
	line: string,
	departAt: string,
	elevators: string[],
) =>
	({
		id,
		departAt,
		arriveAt: "2026-12-05T08:30:00.000Z",
		durationMin: 20,
		steps: [
			{
				type: "elevator",
				from: "a",
				to: "a",
				at: "2026-12-05T08:14:00.000Z",
				elevatorId: "e1",
			},
			{ type: "ride", from: "a", to: "b", at: departAt, line },
		],
		elevators,
	}) as Route;

const check = (risky: boolean, elevatorId = "e1") =>
	({
		risky,
		elevatorId,
		elevator: null,
		label: null,
		reportedAt: null,
		madeAt: null,
	}) as ElevatorCheck;
const verifiedCheck = (elevatorId: string, risky: boolean) =>
	({
		...check(risky, elevatorId),
		elevator: { state: "working" },
		label: "likely_available",
		reportedAt: "2026-12-05T07:50:00.000Z",
		madeAt: "2026-12-05T06:00:00.000Z",
	}) as ElevatorCheck;

describe("journey watch", () => {
	it("checks each elevator when the user reaches it, else at departure", () => {
		expect(
			elevatorStops(
				route("r", "14", "2026-12-05T08:11:00.000Z", ["e0", "e1", "e2"]),
			),
		).toEqual([
			{ id: "e0", at: "2026-12-05T08:11:00.000Z" },
			{ id: "e1", at: "2026-12-05T08:14:00.000Z" },
			{ id: "e2", at: "2026-12-05T08:14:00.000Z" },
		]);
	});

	it("flags below likely available or out of service", () => {
		expect(isRisky("likely_available", "working")).toBe(false);
		expect(isRisky(null, "working")).toBe(false);
		expect(isRisky("uncertain", "working")).toBe(true);
		expect(isRisky("unavailable", undefined)).toBe(true);
		expect(isRisky("likely_available", "out_of_service")).toBe(true);
	});

	it("recommends the alternative with fewer risky elevators, never the same lines", () => {
		const planned = {
			route: route("p", "14", "2026-12-05T08:11:00.000Z", ["e1"]),
			checks: [verifiedCheck("e1", true)],
		};
		const alternative = (id: string, line: string, departAt: string) => ({
			route: route(id, line, departAt, ["e1"]),
			checks: [verifiedCheck("e1", false)],
		});
		const sameLines = alternative("p2", "14", "2026-12-05T08:01:00.000Z");
		const early = alternative("a", "72", "2026-12-05T08:00:00.000Z");
		const late = alternative("b", "72", "2026-12-05T08:04:00.000Z");
		expect(pickBetter(planned, [sameLines, early, late])?.route.id).toBe("b");
		expect(
			pickBetter(planned, [{ ...late, checks: [verifiedCheck("e1", true)] }]),
		).toBeNull();
	});

	it("never recommends an alternative whose elevators are unverified or unchecked", () => {
		const planned = {
			route: route("p", "14", "2026-12-05T08:11:00.000Z", ["e1"]),
			checks: [verifiedCheck("e1", true)],
		};
		const noChecks = {
			route: route("a", "72", "2026-12-05T08:00:00.000Z", ["e1"]),
			checks: [],
		};
		const noEvidence = {
			route: route("b", "72", "2026-12-05T08:04:00.000Z", ["e1"]),
			checks: [check(false, "e1")],
		};
		const noStep = {
			route: {
				...route("c", "73", "2026-12-05T08:05:00.000Z", []),
				steps: [],
			} as Route,
			checks: [],
		};
		expect(pickBetter(planned, [noChecks, noEvidence, noStep])).toBeNull();
	});
});

describe("confirmed alternative", () => {
	const alternative = route("a", "72", "2026-12-05T08:00:00.000Z", ["e1"]);
	const now = new Date("2026-12-05T08:00:00.000Z");

	it("accepts fresh, consistent evidence", () => {
		expect(isConfirmed(alternative, [verifiedCheck("e1", false)], now)).toBe(
			true,
		);
	});

	it("rejects a report and a forecast two days old", () => {
		const stale = {
			...verifiedCheck("e1", false),
			reportedAt: "2026-12-03T07:50:00.000Z",
			madeAt: "2026-12-03T06:00:00.000Z",
		};
		expect(isConfirmed(alternative, [stale], now)).toBe(false);
	});

	it("rejects a missing forecast", () => {
		const noForecast = {
			...verifiedCheck("e1", false),
			label: null,
			madeAt: null,
		};
		expect(isConfirmed(alternative, [noForecast], now)).toBe(false);
	});

	it("rejects a report and a forecast that contradict each other", () => {
		const contradictory = {
			...verifiedCheck("e1", true),
			label: "unavailable" as const,
		};
		expect(isConfirmed(alternative, [contradictory], now)).toBe(false);
	});
});

describe("dismissed alerts", () => {
	const at = (elevatorId: string, minutes: number, extra: object) =>
		({
			elevatorId,
			at: `2026-12-05T08:${String(minutes).padStart(2, "0")}:00.000Z`,
			risky: true,
			elevator: { state: "working" },
			label: "uncertain",
			reportedAt: null,
			madeAt: null,
			...extra,
		}) as unknown as ElevatorCheck;

	it("grades uncertain below unavailable and out of service", () => {
		expect(severity(at("e1", 10, { risky: false }))).toBe(0);
		expect(severity(at("e1", 10, {}))).toBe(1);
		expect(severity(at("e1", 10, { label: "unavailable" }))).toBe(2);
		expect(
			severity(at("e1", 10, { elevator: { state: "out_of_service" } })),
		).toBe(2);
	});

	it("raises an alert that was never dismissed", () => {
		expect(pendingRisk([at("e1", 10, {})], () => undefined)).toMatchObject({
			reopened: false,
		});
	});

	it("keeps a dismissed alert suppressed while conditions are unchanged or better", () => {
		expect(pendingRisk([at("e1", 10, {})], () => 1)).toBeNull();
		expect(pendingRisk([at("e1", 10, {})], () => 2)).toBeNull();
	});

	it("reopens a dismissed alert that materially worsened", () => {
		const worse = at("e1", 10, { label: "unavailable" });
		expect(pendingRisk([worse], () => 1)).toEqual({
			risk: worse,
			reopened: true,
		});
	});

	it("looks past a suppressed elevator to one that worsened or is new", () => {
		const kept = at("e1", 5, {});
		const worse = at("e2", 20, { label: "unavailable" });
		expect(pendingRisk([worse, kept], () => 1)?.risk.elevatorId).toBe("e2");
	});

	it("reads the bare keys of the first version as the worst level", () => {
		expect(parseDismissed(["j:e1"])).toEqual({ "j:e1": 2 });
		expect(parseDismissed({ "j:e1": 1, "j:e2": "x" })).toEqual({ "j:e1": 1 });
		expect(parseDismissed(null)).toEqual({});
	});
});

describe("freshness", () => {
	it("takes the oldest report and forecast run of the route", () => {
		const checks = [
			{ reportedAt: "2026-12-05T07:58:00.000Z", madeAt: null },
			{
				reportedAt: "2026-12-05T07:30:00.000Z",
				madeAt: "2026-12-05T06:00:00.000Z",
			},
			{ reportedAt: null, madeAt: "2026-12-04T23:00:00.000Z" },
		] as ElevatorCheck[];
		expect(freshnessOf(checks)).toEqual({
			reportedAt: "2026-12-05T07:30:00.000Z",
			forecastMadeAt: "2026-12-04T23:00:00.000Z",
		});
		expect(freshnessOf([])).toEqual({ reportedAt: null, forecastMadeAt: null });
	});
});

describe("watch verification", () => {
	const at = "2026-12-05T08:11:00.000Z";
	const withSteps = (steps: unknown[], elevators: string[], extra = {}) =>
		({ ...route("r", "14", at, elevators), steps, ...extra }) as Route;
	const ride = { type: "ride", from: "a", to: "b", at, line: "14" };

	it("is verified when every dependency has usable evidence", () => {
		expect(
			verificationOf(route("r", "14", at, ["e1"]), [
				verifiedCheck("e1", false),
			]),
		).toBe("verified");
	});

	it("stays unverified when a dependency lacks evidence", () => {
		expect(
			verificationOf(route("r", "14", at, ["e1", "e2"]), [
				verifiedCheck("e1", false),
				check(false, "e2"),
			]),
		).toBe("unverified");
		expect(verificationOf(route("r", "14", at, ["e1"]), [])).toBe("unverified");
	});

	it("stays unverified when dependencies are unknown", () => {
		expect(
			verificationOf(withSteps([ride], ["e1"]), [verifiedCheck("e1", false)]),
		).toBe("unverified");
	});

	it("does not count a stale no_recent_data report as evidence", () => {
		const stale = {
			...check(false, "e1"),
			elevator: { state: "no_recent_data" },
			label: null,
			reportedAt: "2026-11-01T07:50:00.000Z",
			madeAt: null,
		} as ElevatorCheck;
		expect(verificationOf(route("r", "14", at, ["e1"]), [stale])).toBe(
			"unverified",
		);
	});

	it("keeps an empty list unverified", () => {
		expect(verificationOf(withSteps([ride], []), [])).toBe("unverified");
	});

	it("confirms an elevator-free route only when the route says so", () => {
		expect(
			verificationOf(withSteps([ride], [], { elevatorFree: true }), []),
		).toBe("elevator-free");
	});

	it("still surfaces a known outage next to an inconclusive check", () => {
		const checks = [verifiedCheck("e1", true), check(false, "e2")];
		expect(pendingRisk(checks, () => undefined)?.risk.elevatorId).toBe("e1");
		expect(verificationOf(route("r", "14", at, ["e1", "e2"]), checks)).toBe(
			"unverified",
		);
	});
});
