import { describe, expect, it } from "vitest";

import type { ElevatorCheck, Route } from "./alert-rule";
import {
	advantageOf,
	checkEvidence,
	checkWord,
	evidenceOf,
	routeChecksOf,
	weakChecks,
} from "./comparison";

const NOW = "2026-12-05T09:00:00.000Z";

const route = (id: string, elevators: string[], withStep = true) =>
	({
		id,
		departAt: "2026-12-05T08:10:00.000Z",
		arriveAt: "2026-12-05T08:30:00.000Z",
		durationMin: 20,
		steps: withStep
			? [
					{
						type: "elevator",
						from: "a",
						to: "a",
						at: "2026-12-05T08:12:00.000Z",
						elevatorId: elevators[0],
					},
				]
			: [],
		elevators,
	}) as unknown as Route;

const check = (
	elevatorId: string,
	risky: boolean,
	extra: Partial<ElevatorCheck> = {},
) => {
	const times = {
		reportedAt: "2026-12-05T08:40:00.000Z",
		madeAt: "2026-12-05T06:00:00.000Z",
		...extra,
	};
	return {
		elevatorId,
		at: "2026-12-05T08:12:00.000Z",
		risky,
		elevator: times.reportedAt ? { state: "working" } : null,
		label: times.madeAt ? "likely_available" : null,
		...times,
	} as ElevatorCheck;
};

const planned = {
	route: route("p", ["e1", "e2"]),
	checks: [check("e1", true), check("e2", true)],
};

describe("evidence", () => {
	it("is missing without a time, stale after 24 hours, else fresh", () => {
		expect(evidenceOf(null, NOW)).toBe("missing");
		expect(evidenceOf("2026-12-04T09:01:00.000Z", NOW)).toBe("fresh");
		expect(evidenceOf("2026-12-04T08:59:00.000Z", NOW)).toBe("stale");
	});

	it("grades the report and the forecast of a check on their own", () => {
		expect(
			checkEvidence(
				check("e1", false, {
					reportedAt: null,
					madeAt: "2026-12-03T00:00:00.000Z",
				}),
				NOW,
			),
		).toEqual({ report: "missing", forecast: "stale" });
	});

	it("lists the elevators of both routes with weak evidence", () => {
		const weak = check("e9", false, { madeAt: null });
		expect(
			weakChecks([planned, { route: route("a", ["e9"]), checks: [weak] }], NOW),
		).toEqual([weak]);
	});
});

describe("advantage of an alternative", () => {
	it("says it avoids the elevators of the plan it no longer uses", () => {
		const alternative = {
			route: route("a", ["e3"]),
			checks: [check("e3", false)],
		};
		expect(advantageOf(planned, alternative)).toEqual({
			kind: "avoids",
			elevatorIds: ["e1", "e2"],
		});
	});

	it("names only the elevators it really avoids", () => {
		const alternative = {
			route: route("a", ["e1"]),
			checks: [check("e1", true)],
		};
		expect(advantageOf(planned, alternative)).toEqual({
			kind: "avoids",
			elevatorIds: ["e2"],
		});
	});

	it("says fewer at-risk elevators when it uses every risky one but reaches some in time", () => {
		const alternative = {
			route: route("a", ["e1", "e2"]),
			checks: [check("e1", true), check("e2", false)],
		};
		expect(advantageOf(planned, alternative)).toEqual({
			kind: "fewer",
			planned: 2,
			alternative: 1,
		});
	});

	it("claims nothing for an alternative without elevator steps", () => {
		const alternative = {
			route: route("a", [], false),
			checks: [],
		};
		expect(advantageOf(planned, alternative)).toBeNull();
	});

	it("claims nothing when a dependency has no report and no forecast", () => {
		const alternative = {
			route: route("a", ["e3"]),
			checks: [check("e3", false, { reportedAt: null, madeAt: null })],
		};
		expect(advantageOf(planned, alternative)).toBeNull();
	});

	it("claims nothing when a dependency was never checked", () => {
		const alternative = { route: route("a", ["e3"]), checks: [] };
		expect(advantageOf(planned, alternative)).toBeNull();
	});

	it("claims nothing when it is not safer", () => {
		const alternative = {
			route: route("a", ["e3", "e4"]),
			checks: [check("e3", true), check("e4", true)],
		};
		expect(advantageOf(planned, alternative)).toBeNull();
	});
});

describe("what a check says at the time of passage", () => {
	const working = (extra: Partial<ElevatorCheck> = {}) =>
		check("e1", false, { madeAt: null, ...extra });

	it("reads a recent working report without a forecast as reported working", () => {
		expect(checkWord(working(), NOW)).toBe(
			"Reported working, forecast unavailable for this time",
		);
	});

	it("tells a stale or missing report apart from a recent one", () => {
		expect(
			checkWord(working({ reportedAt: "2026-12-03T08:00:00.000Z" }), NOW),
		).toBe(
			"Reported working over a day ago, forecast unavailable for this time",
		);
		expect(
			checkWord({ ...working({ reportedAt: null }), elevator: null }, NOW),
		).toBe("No recent status report, forecast unavailable for this time");
	});

	it("keeps a recent outage identifiable, with or without a forecast", () => {
		const out = {
			elevator: { state: "out_of_service" },
		} as Partial<ElevatorCheck>;
		expect(checkWord(working({ ...out, risky: true }), NOW)).toBe(
			"out of service",
		);
		expect(checkWord(check("e1", true, out), NOW)).toBe("out of service");
	});

	it("names an outage even when no forecast covers the time", () => {
		const out = {
			elevator: { state: "out_of_service" },
			label: null,
			reportedAt: NOW,
		} as Partial<ElevatorCheck>;
		expect(checkWord(check("e1", false, out), NOW)).toBe(
			"Reported out of service, forecast unavailable for this time",
		);
		expect(
			checkWord(check("e1", false, { ...out, reportedAt: null }), NOW),
		).toBe(
			"Reported out of service over a day ago, forecast unavailable for this time",
		);
	});

	it("says the forecast when there is one", () => {
		expect(checkWord(check("e1", false), NOW)).toBe("likely available");
		expect(
			checkWord(check("e1", true, { label: "unavailable" } as never), NOW),
		).toBe("unavailable");
	});
});

describe("what the elevators of a route show", () => {
	const flat = { ...route("f", []), steps: [], elevatorFree: true } as Route;

	it("shows no elevator needed only for a confirmed elevator-free route", () => {
		expect(routeChecksOf(flat, [])).toBe("elevator-free");
		expect(routeChecksOf(route("u", [], false), [])).toBe("unverified");
	});

	it("keeps a missing check for a route that does need elevators", () => {
		expect(routeChecksOf(route("a", ["e1"]), [])).toBe("unchecked");
		expect(routeChecksOf(route("a", ["e1"]), [check("e1", false)])).toBe(
			"checked",
		);
	});
});
