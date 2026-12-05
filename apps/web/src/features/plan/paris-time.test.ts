import { describe, expect, it } from "vitest";

import { nextDay, parisInstant, parisNow, planDate, TIME } from "./paris-time";

// vitest.config.ts runs the tests with TZ=Europe/London, a device one hour behind Paris.
describe("paris time", () => {
	it("runs on a device outside Paris", () => {
		expect(new Date(2026, 11, 5).getTimezoneOffset()).toBe(0);
	});

	it("reads a Paris time in winter and in summer", () => {
		expect(parisInstant("2026-12-05", "08:30")?.toISOString()).toBe(
			"2026-12-05T07:30:00.000Z",
		);
		expect(parisInstant("2026-07-01", "08:30")?.toISOString()).toBe(
			"2026-07-01T06:30:00.000Z",
		);
	});

	it("moves a time in the spring gap forward by an hour", () => {
		// Clocks go from 02:00 to 03:00 on 2027-03-28: 02:30 reads as 03:30.
		expect(parisInstant("2027-03-28", "02:30")?.toISOString()).toBe(
			"2027-03-28T01:30:00.000Z",
		);
	});

	it("takes the first 02:30 of the autumn fold", () => {
		expect(parisInstant("2027-10-31", "02:30")?.toISOString()).toBe(
			"2027-10-31T00:30:00.000Z",
		);
	});

	it("gives today and tomorrow in Paris, not on the device", () => {
		// 23:30 in London is already 00:30 the next day in Paris.
		const now = parisNow(new Date("2026-12-05T23:30:00Z"));
		expect(now).toEqual({ date: "2026-12-06", time: "00:30" });
		expect(nextDay(now.date)).toBe("2026-12-07");
		expect(nextDay("2027-03-27")).toBe("2027-03-28");
	});

	it("gives no instant for a cleared or impossible time", () => {
		expect(parisInstant("2026-12-05", "")).toBeNull();
		expect(parisInstant("2026-12-05", "99:99")).toBeNull();
		expect(parisInstant("2026-12-05", "24:00")).toBeNull();
		expect(parisInstant("2026-13-45", "08:30")).toBeNull();
	});

	it("accepts only 24-hour times in the URL", () => {
		expect(["00:00", "08:30", "23:59"].every((t) => TIME.test(t))).toBe(true);
		expect(
			["", "8:30", "24:00", "99:99", "12:60"].some((t) => TIME.test(t)),
		).toBe(false);
	});

	it("keeps a URL date only when it is today or tomorrow", () => {
		expect(planDate("2026-12-06", "2026-12-05")).toBe("2026-12-06");
		expect(planDate("2026-12-05", "2026-12-05")).toBe("2026-12-05");
		expect(planDate(undefined, "2026-12-05")).toBe("2026-12-05");
		for (const far of ["2026-12-04", "2099-01-01", "2026-02-30", "2026-13-45"])
			expect(planDate(far, "2026-12-05")).toBe("2026-12-05");
	});
});
