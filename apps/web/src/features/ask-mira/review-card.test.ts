import type { UIMessage } from "ai";
import { expect, test } from "vitest";

import { reviewCard } from "./review-card";

const message = (output: unknown, state = "output-available") =>
	({
		id: "m",
		role: "assistant",
		parts: [{ type: "tool-review_journey", state, output }],
	}) as unknown as UIMessage;

const alternative = {
	id: "1-20261208T085000",
	label: "Bus 72",
	departAt: "2026-12-08T07:50:00.000Z",
	arriveAtParis: "09:30",
	departShiftMinutes: -7,
	arriveShiftMinutes: 0,
	durationMinutes: 32,
	elevators: 0,
	avoidsAtRiskElevators: 0,
};

const gareDeLyon = {
	station: "Gare de Lyon",
	passageAtParis: "09:26",
	state: "working",
	forecast: "uncertain",
	atRisk: true,
	issues: [],
};

test("keep reads as keep with a supported reason", () => {
	const card = reviewCard(
		message({
			outcome: "keep",
			plan: {
				state: "clear",
				elevators: [
					{ ...gareDeLyon, forecast: "likely_available", atRisk: false },
					{ station: "Auber", forecast: "likely_available", issues: [] },
				],
			},
			uncertainty: [],
		}),
	);
	expect(card).toMatchObject({ verdict: "keep", title: "Keep this journey" });
	expect(card?.detail).toContain("2 elevators");
	expect(card?.chips).toEqual(["2 elevators checked", "All look available"]);
	expect(card?.evidence[0]).toEqual({
		tone: "ok",
		text: "Gare de Lyon · likely available at 09:26",
	});
	expect(card?.alternative).toBeUndefined();
});

test("review_alternative carries the trade-off, the evidence and the exact alternative", () => {
	const card = reviewCard(
		message({
			outcome: "review_alternative",
			plan: { state: "risky", elevators: [gareDeLyon] },
			alternative,
		}),
		{ currentRoute: "Line 14" },
	);
	expect(card).toMatchObject({
		verdict: "review_alternative",
		title: "View an alternative",
		detail: "Take Bus 72 instead of Line 14.",
		alternative: { routeId: alternative.id, departAt: alternative.departAt },
	});
	expect(card?.chips).toEqual([
		"Same arrival, 09:30",
		"Leave 7 min earlier",
		"No elevator needed",
		"32 min",
	]);
	expect(card?.evidence).toEqual([
		{ tone: "risk", text: "Avoids Gare de Lyon · uncertain at 09:26" },
	]);
});

test("an alternative that still needs elevators says what it avoids", () => {
	const card = reviewCard(
		message({
			outcome: "review_alternative",
			alternative: {
				...alternative,
				elevators: 1,
				avoidsAtRiskElevators: 1,
				arriveShiftMinutes: 5,
			},
		}),
	);
	expect(card?.chips).toContain("Avoids 1 at-risk elevator");
	expect(card?.chips[0]).toBe("Arrive 09:30, 5 min later");
	expect(card?.detail).toBe("Take Bus 72.");
});

test("uncertain says what could not be verified", () => {
	const card = reviewCard(
		message({
			outcome: "uncertain",
			plan: {
				state: "uncertain",
				elevators: [{ station: "Auber", issues: ["stale_report"] }],
			},
			uncertainty: ["stale_report", "missing_forecast", "journey_over"],
		}),
	);
	expect(card).toMatchObject({
		verdict: "uncertain",
		title: "Needs verification",
	});
	expect(card?.detail).toBe(
		"Mira could not verify an elevator report that is over a day old or a forecast for when you reach an elevator.",
	);
	expect(card?.evidence).toEqual([
		{ tone: "unknown", text: "Auber · no recent status report" },
	]);
});

test("a recent working report without a forecast reads as reported working, not as no data", () => {
	const card = reviewCard(
		message({
			outcome: "uncertain",
			plan: {
				state: "uncertain",
				elevators: [
					{
						station: "Châtelet",
						passageAtParis: "19:38",
						state: "working",
						forecast: null,
						atRisk: false,
						issues: ["missing_forecast"],
					},
					{
						station: "Auber",
						passageAtParis: "19:45",
						state: "working",
						forecast: null,
						atRisk: false,
						issues: ["stale_report", "missing_forecast"],
					},
					{
						station: "Gare de Lyon",
						passageAtParis: "19:50",
						state: "out_of_service",
						forecast: null,
						atRisk: true,
						issues: ["missing_forecast"],
					},
				],
			},
			uncertainty: ["missing_forecast"],
		}),
	);
	expect(card?.evidence.map((line) => line.text)).toEqual([
		"Châtelet · reported working, forecast unavailable at 19:38",
		"Auber · no recent status report at 19:45",
		"Gare de Lyon · reported out of service, forecast unavailable at 19:50",
	]);
	expect(card?.detail).toBe(
		"Mira could not verify a forecast for when you reach an elevator.",
	);
});

test("a failed review is still needs verification", () => {
	expect(
		reviewCard(message({ outcome: "uncertain", error: "review_unavailable" }))
			?.detail,
	).toContain("could not run");
});

test.each([
	[
		"an alternative without a valid departure",
		{
			outcome: "review_alternative",
			alternative: { id: "x", departAt: "soon" },
		},
	],
	["an unknown outcome", { outcome: "maybe" }],
	["a missing output", undefined],
])("renders as text for %s", (_, output) => {
	expect(reviewCard(message(output))).toBeNull();
});

test("renders as text while running, for other tools and older messages", () => {
	expect(
		reviewCard(message({ outcome: "keep" }, "input-available")),
	).toBeNull();
	expect(
		reviewCard({
			id: "m",
			role: "assistant",
			parts: [{ type: "text", text: "Hello" }],
		} as UIMessage),
	).toBeNull();
	expect(
		reviewCard({
			id: "m",
			role: "assistant",
			parts: [
				{
					type: "tool-get_elevator_status",
					state: "output-available",
					output: { outcome: "keep" },
				},
			],
		} as unknown as UIMessage),
	).toBeNull();
});

test("the last finished review wins", () => {
	const card = reviewCard({
		id: "m",
		role: "assistant",
		parts: [
			{
				type: "tool-review_journey",
				state: "output-available",
				output: { outcome: "uncertain" },
			},
			{
				type: "tool-review_journey",
				state: "output-available",
				output: { outcome: "keep" },
			},
		],
	} as unknown as UIMessage);
	expect(card?.verdict).toBe("keep");
});
