import { expect, test } from "vitest";

import {
	elevatorDependencies,
	fewestElevators,
	isElevatorFree,
} from "./dependencies";

const ride = { type: "ride" as const, from: "A", to: "B", at: "", line: "14" };
const lift = (elevatorId: string) => ({
	type: "elevator" as const,
	from: "A",
	to: "A",
	at: "",
	elevatorId,
});

const verified = (id: string, elevators: string[]) => ({
	id,
	steps: [lift(elevators[0] ?? ""), ride],
	elevators,
});
const guessed = (id: string, elevators: string[]) => ({
	id,
	steps: [ride],
	elevators,
});

test("verifies dependencies only from elevator steps", () => {
	expect(elevatorDependencies(verified("a", ["e1", "e2"]))).toEqual({
		verified: true,
		elevatorIds: ["e1", "e2"],
	});
	expect(elevatorDependencies(guessed("b", ["e1", "e2"]))).toEqual({
		verified: false,
	});
});

test("never reads missing elevator data as no elevator needed", () => {
	expect(elevatorDependencies(guessed("c", []))).toEqual({ verified: false });
});

test("flags the verified route with strictly fewer elevators", () => {
	const routes = [
		verified("a", ["e1"]),
		verified("b", ["e1", "e2"]),
		guessed("c", []),
	];
	expect([...fewestElevators(routes)]).toEqual(["a"]);
});

test("gives no advantage over an unverified route or on a tie", () => {
	expect(fewestElevators([verified("a", ["e1"]), guessed("b", [])]).size).toBe(
		0,
	);
	expect(
		fewestElevators([verified("a", ["e1"]), verified("b", ["e2"])]).size,
	).toBe(0);
});

test("confirms an elevator-free route only from the explicit flag", () => {
	expect(
		elevatorDependencies({ ...guessed("d", []), elevatorFree: true }),
	).toEqual({ verified: true, elevatorIds: [] });
	expect(
		elevatorDependencies({ ...guessed("e", ["e1"]), elevatorFree: true }),
	).toEqual({ verified: false });
});

test("knows a route is elevator-free only when confirmed empty", () => {
	expect(isElevatorFree({ ...guessed("f", []), elevatorFree: true })).toBe(
		true,
	);
	expect(isElevatorFree(guessed("g", []))).toBe(false);
	expect(isElevatorFree(verified("h", ["e1"]))).toBe(false);
});
