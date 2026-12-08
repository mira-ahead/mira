import { expect, test } from "vitest";

import { watchLog } from "./watch-log";

const journey = {
	savedAt: "2026-12-04T19:00:00.000Z",
	departAt: "2026-12-05T08:11:00.000Z",
	from: { id: "a", name: "Châtelet" },
};

test("lists planned, each report checked, watching now and departure", () => {
	const log = watchLog(
		journey,
		[
			{
				state: "working",
				reportedAt: "2026-12-05T06:30:00.000Z",
			},
			{
				state: "no_recent_data",
				reportedAt: "2026-12-05T06:30:00.000Z",
			},
			// Reported before the journey was saved: not a check Mira made for it.
			{
				state: "working",
				reportedAt: "2026-12-04T10:00:00.000Z",
			},
		],
		new Date("2026-12-05T07:00:00.000Z"),
	);
	expect(log.map((e) => e.kind)).toEqual([
		"planned",
		"check",
		"watching",
		"departure",
	]);
	expect(log[0]?.detail).toBe("Mira started watching 3 elevators");
	// no_recent_data never reads as Working.
	expect(log[1]?.detail).toBe("1 No recent data · 1 Working");
});

test("stops watching once the departure has passed", () => {
	const log = watchLog(journey, [], new Date("2026-12-05T09:00:00.000Z"));
	expect(log.map((e) => e.kind)).toEqual(["planned", "departure"]);
});

test("never says a route has no elevator unless it is confirmed", () => {
	const now = new Date("2026-12-05T07:00:00.000Z");
	expect(watchLog(journey, [], now)[0]?.detail).toMatch(/can't verify/);
	expect(watchLog(journey, [], now, true)[0]?.detail).toBe(
		"Step-free, no elevator on the way",
	);
});
