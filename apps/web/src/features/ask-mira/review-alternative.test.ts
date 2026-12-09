import type { UIMessage } from "ai";
import { expect, test } from "vitest";

import { reviewedAlternative } from "./review-alternative";

const message = (part: Record<string, unknown>) =>
	({ id: "m", role: "assistant", parts: [part] }) as unknown as UIMessage;

const alternative = {
	id: "1-20261208T085000",
	departAt: "2026-12-08T07:50:00.000Z",
};

test("reads the alternative of a finished review", () => {
	expect(
		reviewedAlternative(
			message({
				type: "tool-review_journey",
				state: "output-available",
				output: { outcome: "review_alternative", alternative },
			}),
		),
	).toEqual({ routeId: alternative.id, departAt: alternative.departAt });
});

test.each([
	["a keep", { outcome: "keep" }],
	["an uncertain review", { outcome: "uncertain" }],
	[
		"an alternative without a valid departure",
		{
			outcome: "review_alternative",
			alternative: { id: "x", departAt: "soon" },
		},
	],
])("offers nothing for %s", (_, output) => {
	expect(
		reviewedAlternative(
			message({
				type: "tool-review_journey",
				state: "output-available",
				output,
			}),
		),
	).toBeNull();
});

test("offers nothing while the review is still running or for another tool", () => {
	expect(
		reviewedAlternative(
			message({ type: "tool-review_journey", state: "input-available" }),
		),
	).toBeNull();
	expect(
		reviewedAlternative(
			message({
				type: "tool-get_elevator_status",
				state: "output-available",
				output: { outcome: "review_alternative", alternative },
			}),
		),
	).toBeNull();
});
