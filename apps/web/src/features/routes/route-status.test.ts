import { expect, test } from "vitest";

import { NO_ELEVATOR_NEEDED, routeStatus } from "./route-status";

const lift = (elevatorId: string) => ({
	type: "elevator" as const,
	from: "A",
	to: "A",
	at: "",
	elevatorId,
});
const ride = { type: "ride" as const, from: "A", to: "B", at: "", line: "14" };

const withLifts = (...ids: string[]) => ({
	steps: [...ids.map(lift), ride],
	elevators: ids,
});
const states = (
	entries: Record<string, "working" | "out_of_service" | "no_recent_data">,
) => new Map(Object.entries(entries).map(([id, state]) => [id, { state }]));

test("a route with only current reports says reported working, never no issues", () => {
	expect(
		routeStatus(
			withLifts("e1", "e2"),
			states({ e1: "working", e2: "working" }),
		),
	).toEqual({
		kind: "reported",
		state: "working",
		label: "Reported working",
		count: 2,
	});
});

test("a recent outage and a missing report stay distinct from working", () => {
	expect(
		routeStatus(
			withLifts("e1", "e2"),
			states({ e1: "working", e2: "out_of_service" }),
		),
	).toMatchObject({
		state: "out_of_service",
		label: "Reported out of service",
	});
	expect(
		routeStatus(withLifts("e1", "e2"), states({ e1: "working" })),
	).toMatchObject({
		state: "no_recent_data",
		label: "No recent report",
	});
});

test("a confirmed elevator-free route needs no elevator, and an unverified one says nothing", () => {
	expect(
		routeStatus(
			{ steps: [ride], elevators: [], elevatorFree: true },
			new Map(),
		),
	).toEqual({ kind: "elevator-free" });
	expect(NO_ELEVATOR_NEEDED).toBe("No elevator needed");
	expect(routeStatus({ steps: [ride], elevators: [] }, new Map())).toEqual({
		kind: "unverified",
	});
	expect(
		routeStatus(
			{ steps: [ride], elevators: ["e1"] },
			states({ e1: "working" }),
		),
	).toEqual({
		kind: "unverified",
	});
});
