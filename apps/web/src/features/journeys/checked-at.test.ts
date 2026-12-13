import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { checkedAtLabel } from "./checked-at";

beforeEach(() => {
	vi.useFakeTimers();
	vi.setSystemTime(new Date("2026-12-13T09:00:00.000Z"));
});
afterEach(() => vi.useRealTimers());

test("shows only the time for a check made today", () => {
	expect(checkedAtLabel("2026-12-13T07:42:00.000Z", false)).toBe(
		"Last checked at 8:42 AM",
	);
});

test("adds the day when the check is from another day", () => {
	expect(checkedAtLabel("2026-12-12T07:42:00.000Z", false)).toBe(
		"Last checked yesterday at 8:42 AM",
	);
	expect(checkedAtLabel("2026-12-10T07:42:00.000Z", false)).toBe(
		"Last checked Thu 10 Dec at 8:42 AM",
	);
});

test("calls it the last success after a failed check", () => {
	expect(checkedAtLabel("2026-12-13T07:42:00.000Z", true)).toBe(
		"Last successful check at 8:42 AM",
	);
});
