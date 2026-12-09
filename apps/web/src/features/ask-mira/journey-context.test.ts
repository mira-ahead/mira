import { expect, test } from "vitest";

import type { SavedJourney } from "../journeys/store";
import { buildJourneyAttachment } from "./journey-context";

const journey = (overrides: Partial<SavedJourney> = {}): SavedJourney => ({
	id: "j1",
	from: { id: "a", name: "Gare de Lyon" },
	to: { id: "b", name: "Nation" },
	departAt: "2026-12-06T12:00:00.000Z",
	arriveAt: "2026-12-06T12:30:00.000Z",
	savedAt: "2026-12-06T09:00:00.000Z",
	route: {
		steps: [
			{ type: "ride", line: "1", at: "2026-12-06T12:00:00.000Z" },
			{ type: "elevator", elevatorId: "e1", at: "2026-12-06T12:05:00.000Z" },
		],
		elevators: ["e1", "e2"],
	},
	...overrides,
});

const attached = (...args: Parameters<typeof buildJourneyAttachment>) => {
	const result = buildJourneyAttachment(...args);
	if (result.status !== "attached") throw new Error("expected attached");
	return result;
};

test("builds the context of a planned journey with verified elevators", () => {
	const { context, chip } = attached(journey(), { kept: false });
	expect(context).toEqual({
		origin: "Gare de Lyon",
		destination: "Nation",
		originId: "a",
		destinationId: "b",
		departAt: "2026-12-06T12:00:00.000Z",
		arriveAt: "2026-12-06T12:30:00.000Z",
		preferences: { stepFree: true },
		route: {
			decision: "planned",
			label: "Line 1",
			elevators: {
				verification: "verified",
				ids: ["e1", "e2"],
				passages: [
					{ id: "e1", at: "2026-12-06T12:05:00.000Z" },
					{ id: "e2", at: "2026-12-06T12:05:00.000Z" },
				],
			},
		},
	});
	expect(chip).toEqual({
		title: "Gare de Lyon → Nation",
		routeLabel: "Line 1",
		unverified: false,
	});
});

test("reports a switched route with the route it replaced", () => {
	const { context } = attached(journey(), {
		kept: false,
		previousLabel: "Line 14",
	});
	expect(context.route).toMatchObject({
		decision: "switched",
		previousLabel: "Line 14",
	});
});

test("a plan kept after a switch is reported as kept", () => {
	const { context } = attached(journey(), {
		kept: true,
		previousLabel: "Line 14",
	});
	expect(context.route.decision).toBe("kept");
});

test("labels a route without a ride line as a planned route", () => {
	const { context } = attached(
		journey({ route: { steps: [{ type: "walk" }], elevators: [] } }),
		{ kept: false },
	);
	expect(context.route.label).toBe("Planned route");
});

test("reports a kept plan", () => {
	expect(attached(journey(), { kept: true }).context.route.decision).toBe(
		"kept",
	);
});

test("verifies a route that has an elevator step", () => {
	const { context } = attached(
		journey({
			route: {
				steps: [{ type: "elevator", elevatorId: "e1", at: "x" }],
				elevators: [],
			},
		}),
		{ kept: false },
	);
	// An elevator step always counts as a dependency; elevator-free routes stay unverified.
	expect(context.route.elevators.verification).toBe("verified");
});

test("omits the ids and marks them unverified without an elevator step", () => {
	const { context, chip } = attached(
		journey({ route: { steps: [{ type: "walk" }], elevators: ["e9"] } }),
		{ kept: false },
	);
	expect(context.route.elevators).toEqual({ verification: "unverified" });
	expect(chip.unverified).toBe(true);
});

test("treats too many elevators as unverified instead of truncating", () => {
	const ids = Array.from({ length: 21 }, (_, i) => `e${i}`);
	const { context } = attached(
		journey({
			route: {
				steps: ids.map((elevatorId) => ({ type: "elevator", elevatorId })),
				elevators: ids,
			},
		}),
		{ kept: false },
	);
	expect(context.route.elevators).toEqual({ verification: "unverified" });
});

test.each([
	["a missing journey", undefined],
	["a damaged route", journey({ route: null })],
	["an unreadable time", journey({ departAt: "tomorrow" })],
	[
		"an arrival before the departure",
		journey({ arriveAt: "2026-12-06T11:00:00.000Z" }),
	],
	["a blank place name", journey({ to: { id: "b", name: "  " } })],
])("is unavailable for %s", (_name, saved) => {
	expect(buildJourneyAttachment(saved, { kept: false })).toEqual({
		status: "unavailable",
	});
});

test("treats a route with an unreadable step as unavailable without throwing", () => {
	for (const steps of [[null], [undefined], ["ride"], [{}], [{ type: 1 }]]) {
		expect(
			buildJourneyAttachment(journey({ route: { steps, elevators: [] } }), {
				kept: false,
			}),
		).toEqual({ status: "unavailable" });
	}
});

test("treats a step with a non-text field as unavailable", () => {
	expect(
		buildJourneyAttachment(
			journey({
				route: { steps: [{ type: "ride", line: {} }], elevators: [] },
			}),
			{ kept: false },
		),
	).toEqual({ status: "unavailable" });
});

test("sends no place id or passage time the saved journey cannot vouch for", () => {
	const { context } = attached(
		journey({
			from: { id: " ", name: "Gare de Lyon" },
			route: {
				steps: [
					{ type: "ride", line: "1" },
					{ type: "elevator", elevatorId: "e1" },
				],
				elevators: ["e1"],
			},
		}),
		{ kept: false },
	);
	expect(context).not.toHaveProperty("originId");
	expect(context.route.elevators).toEqual({
		verification: "verified",
		ids: ["e1"],
	});
});
