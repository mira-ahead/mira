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
	departAt: "2026-12-08T07:50:00.000Z",
	departShiftMinutes: -10,
	arriveShiftMinutes: 5,
	durationMinutes: 32,
	avoidsAtRiskElevators: 1,
};

test("keep reads as keep with a supported reason", () => {
	const card = reviewCard(
		message({
			outcome: "keep",
			plan: { state: "clear", elevators: [{ id: "a" }, { id: "b" }] },
			uncertainty: [],
		}),
	);
	expect(card).toMatchObject({ verdict: "keep", title: "Keep this journey" });
	expect(card?.detail).toContain("2 elevators");
	expect(card?.alternative).toBeUndefined();
});

test("review_alternative carries the trade-off and the exact alternative", () => {
	const card = reviewCard(
		message({ outcome: "review_alternative", alternative }),
	);
	expect(card).toMatchObject({
		verdict: "review_alternative",
		title: "View an alternative",
		alternative: { routeId: alternative.id, departAt: alternative.departAt },
	});
	expect(card?.detail).toBe(
		"Leaves 10 min earlier, arrives 5 min later, takes 32 min, avoids 1 at-risk elevator.",
	);
});

test("uncertain says what could not be verified", () => {
	const card = reviewCard(
		message({
			outcome: "uncertain",
			uncertainty: ["stale_report", "missing_forecast", "journey_over"],
		}),
	);
	expect(card).toMatchObject({
		verdict: "uncertain",
		title: "Needs verification",
	});
	expect(card?.detail).toBe(
		"Mira could not verify an elevator report that is over a day old or a forecast for an elevator.",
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
