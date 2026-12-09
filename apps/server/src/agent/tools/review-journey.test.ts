import { describe, expect, it, vi } from "vitest";

import { toolsFor } from "../agent";
import {
	DEMO_JOURNEY,
	DEMO_NOW,
	demoDeps,
} from "../review/fixtures/demo-scenario";
import { reviewJourney } from "../review/review";
import {
	createReviewJourney,
	reviewFailed,
	reviewMetadata,
} from "./review-journey";

const call = (journey = DEMO_JOURNEY, deps = demoDeps("compare")) => {
	const execute = createReviewJourney(journey, deps).execute;
	if (!execute) throw new Error("review_journey has no execute");
	return execute({}, { toolCallId: "call-1", messages: [], context: {} });
};

describe("review_journey", () => {
	it("is offered with an attached journey, next to the status tool", () => {
		expect(Object.keys(toolsFor(DEMO_JOURNEY))).toEqual([
			"get_elevator_status",
			"review_journey",
		]);
	});

	it("is not offered without an attached journey, so a station question keeps the fast path", () => {
		expect(Object.keys(toolsFor())).toEqual(["get_elevator_status"]);
	});

	it("reviews the attached journey and takes no journey data from the model", async () => {
		vi.useFakeTimers({ now: DEMO_NOW, toFake: ["Date"] });
		try {
			const result = await call();

			expect(result).toMatchObject({
				outcome: "review_alternative",
				alternative: { id: "1-20261208T085000" },
			});
		} finally {
			vi.useRealTimers();
		}
	});

	it("answers uncertain when the review itself fails", async () => {
		const deps = demoDeps("compare");
		vi.spyOn(console, "error").mockImplementation(() => {});
		vi.useFakeTimers({ now: DEMO_NOW, toFake: ["Date"] });

		const result = await call(DEMO_JOURNEY, {
			...deps,
			readElevators: async () => {
				throw new Error("clickhouse down");
			},
		});

		vi.useRealTimers();
		expect(result).toEqual({
			outcome: "uncertain",
			error: "review_unavailable",
		});
	});
});

describe("reviewMetadata", () => {
	it("keeps the outcome and the reason codes, and nothing else", async () => {
		const review = await reviewJourney(
			DEMO_JOURNEY,
			demoDeps("uncertain"),
			DEMO_NOW,
		);
		const metadata = reviewMetadata(review);

		expect(Object.keys(metadata).sort()).toEqual(["outcome", "reasons"]);
		expect(metadata["outcome"]).toBe(review.outcome);
		expect(metadata["reasons"]).toBe(review.uncertainty.join(","));
		const text = JSON.stringify(metadata);
		for (const name of ["Châtelet", "Gare de Lyon", "Auber"]) {
			expect(text).not.toContain(name);
		}
	});

	it("reports a failed review by its error code", () => {
		expect(reviewMetadata(reviewFailed)).toEqual({
			outcome: "uncertain",
			reasons: "review_unavailable",
		});
	});
});
