import { expect, test } from "vitest";

import {
	parseAskSearch,
	REVIEW_QUESTION,
	reviewPrefill,
} from "./review-question";

test("keeps the journey and the review flag from the URL", () => {
	expect(parseAskSearch({ journey: "j1", review: true })).toEqual({
		journey: "j1",
		review: true,
	});
});

test("accepts review given as the string true", () => {
	expect(parseAskSearch({ journey: "j1", review: "true" }).review).toBe(true);
});

test("drops review without a journey", () => {
	expect(parseAskSearch({ review: true })).toEqual({
		journey: undefined,
		review: undefined,
	});
	expect(parseAskSearch({ journey: "", review: true }).review).toBeUndefined();
});

test("ignores anything that is not a review flag or a journey id", () => {
	expect(
		parseAskSearch({ journey: "j1", review: "yes" }).review,
	).toBeUndefined();
	expect(parseAskSearch({ journey: 42, review: 1 })).toEqual({
		journey: undefined,
		review: undefined,
	});
});

test("starts with the review question for a readable journey", () => {
	expect(reviewPrefill(true, { status: "attached" })).toBe(REVIEW_QUESTION);
});

test("starts empty when the journey cannot be read, is detached or no review was asked", () => {
	expect(reviewPrefill(true, { status: "unavailable" })).toBe("");
	expect(reviewPrefill(true, null)).toBe("");
	expect(reviewPrefill(undefined, { status: "attached" })).toBe("");
});
test("keeps an elevator question separate from an attached journey", () => {
	expect(parseAskSearch({ elevator: "E1" })).toEqual({ elevator: "E1" });
	expect(
		parseAskSearch({ journey: "j1", elevator: "E1" }).elevator,
	).toBeUndefined();
});
