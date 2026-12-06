import { expect, test } from "vitest";

import type { SavedJourney } from "@/features/journeys/store";
import { riskContext } from "./context";
import { clampChoice, earliestChoice, latestChoice } from "./journey-time";

const now = new Date("2026-12-06T10:20:00.000Z");

const journey = (overrides: Partial<SavedJourney> = {}): SavedJourney => ({
	id: "j1",
	from: { id: "a", name: "Gare de Lyon" },
	to: { id: "b", name: "Nation" },
	departAt: "2026-12-06T12:00:00.000Z",
	arriveAt: "2026-12-06T12:30:00.000Z",
	savedAt: "2026-12-06T09:00:00.000Z",
	route: {
		steps: [
			{ type: "walk", at: "2026-12-06T12:00:00.000Z" },
			{ type: "elevator", elevatorId: "e1", at: "2026-12-06T12:05:00.000Z" },
		],
		elevators: ["e1", "e2"],
	},
	...overrides,
});

test("uses the elevators of the saved journey", () => {
	const saved = journey();
	expect(riskContext(saved, now)).toEqual({
		status: "ready",
		journey: saved,
		elevatorIds: ["e1", "e2"],
	});
});

test("a missing journey is not ready", () => {
	expect(riskContext(undefined, now)).toEqual({ status: "missing" });
});

test("a route that cannot be read is invalid", () => {
	expect(riskContext(journey({ route: null }), now)).toEqual({
		status: "invalid",
	});
	expect(
		riskContext(journey({ route: { steps: [], elevators: [1] } }), now),
	).toEqual({ status: "invalid" });
	expect(riskContext(journey({ arriveAt: "nope" }), now)).toEqual({
		status: "invalid",
	});
	expect(riskContext(journey({ departAt: "nope" }), now)).toEqual({
		status: "invalid",
	});
});

test("a journey already over is not ready", () => {
	expect(
		riskContext(journey({ arriveAt: "2026-12-06T09:00:00.000Z" }), now),
	).toEqual({ status: "over" });
});

test("dependencies a route cannot vouch for stay unverified", () => {
	const guess = { steps: [{ type: "walk", at: "x" }], elevators: ["e9"] };
	expect(riskContext(journey({ route: guess }), now)).toEqual({
		status: "unverified",
	});
	expect(
		riskContext(journey({ route: { steps: [], elevators: [] } }), now),
	).toEqual({ status: "unverified" });
});

test("the selected time stays inside the forecast window", () => {
	expect(clampChoice(new Date("2026-12-06T10:30:00.000Z"), now)).toEqual(
		earliestChoice(now),
	);
	expect(clampChoice(new Date("2026-12-09T10:30:00.000Z"), now)).toEqual(
		latestChoice(now),
	);
	const inside = new Date("2026-12-06T15:00:00.000Z");
	expect(clampChoice(inside, now)).toEqual(inside);
});
