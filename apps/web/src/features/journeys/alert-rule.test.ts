import { describe, expect, it } from "vitest";

import {
	type ElevatorCheck,
	elevatorStops,
	isRisky,
	pickBetter,
	type Route,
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

const check = (risky: boolean) => ({ risky }) as ElevatorCheck;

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
			checks: [check(true)],
		};
		const sameLines = {
			route: route("p2", "14", "2026-12-05T08:01:00.000Z", []),
			checks: [],
		};
		const early = {
			route: route("a", "72", "2026-12-05T08:00:00.000Z", []),
			checks: [],
		};
		const late = {
			route: route("b", "72", "2026-12-05T08:04:00.000Z", []),
			checks: [],
		};
		expect(pickBetter(planned, [sameLines, early, late])?.route.id).toBe("b");
		expect(
			pickBetter(planned, [{ ...late, checks: [check(true)] }]),
		).toBeNull();
	});
});
