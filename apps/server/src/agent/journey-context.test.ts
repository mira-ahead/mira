import { afterEach, describe, expect, it, vi } from "vitest";
import { journeyTraceMetadata, resolveJourneyContext } from "./journey-context";
import { buildSystemPrompt } from "./prompt";

const now = new Date("2026-12-05T12:00:00Z");
const hoursAgo = (hours: number) =>
	Math.floor(now.getTime() / 1000) - hours * 3600;

const row = (overrides: Record<string, unknown>) => ({
	id: "lift-1",
	station_id: "71426",
	station_name: "Gare de Lyon",
	situation: "Quai ligne 1",
	direction: "La Défense",
	lat: 48.84,
	lon: 2.37,
	status: "available",
	reason: null,
	state_since: hoursAgo(5),
	reported_at: hoursAgo(1),
	...overrides,
});

const stubRows = (rows: Record<string, unknown>[]) => {
	const fetchMock = vi.fn(
		async () =>
			new Response(rows.map((r) => `${JSON.stringify(r)}\n`).join("")),
	);
	vi.stubGlobal("fetch", fetchMock);
	return fetchMock;
};

const context = (overrides: Record<string, unknown> = {}) => ({
	origin: "Gare de Lyon",
	destination: "La Défense",
	departAt: "2026-12-05T13:00:00Z",
	arriveAt: "2026-12-05T14:40:00+01:00",
	preferences: { stepFree: true },
	route: {
		label: "Line 14 then RER A",
		decision: "planned",
		elevators: { verification: "verified", ids: ["lift-1", "lift-2"] },
	},
	...overrides,
});

describe("resolveJourneyContext", () => {
	afterEach(() => vi.unstubAllGlobals());

	it("resolves the current status of every verified elevator", async () => {
		stubRows([
			row({ id: "lift-1" }),
			row({ id: "lift-2", status: "notavailable", reason: "liftFailure" }),
			row({ id: "other" }),
		]);

		const result = await resolveJourneyContext(context(), now);

		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.journey.elevators.map((e) => [e.id, e.state])).toEqual([
			["lift-1", "working"],
			["lift-2", "out_of_service"],
		]);
	});

	it("accepts place ids and passage times, and journeys saved without them", async () => {
		stubRows([row({ id: "lift-1" }), row({ id: "lift-2" })]);
		const withReview = context({
			originId: "stop_area:IDFM:71264",
			destinationId: "stop_area:IDFM:73626",
			route: {
				label: "Line 14",
				decision: "planned",
				elevators: {
					verification: "verified",
					ids: ["lift-1", "lift-2"],
					passages: [{ id: "lift-1", at: "2026-12-05T13:05:00Z" }],
				},
			},
		});

		expect((await resolveJourneyContext(withReview, now)).ok).toBe(true);
		expect((await resolveJourneyContext(context(), now)).ok).toBe(true);
	});

	it("rejects a passage with an invalid time or an empty place id", async () => {
		stubRows([row({ id: "lift-1" }), row({ id: "lift-2" })]);
		const badTime = context({
			route: {
				label: "Line 14",
				decision: "planned",
				elevators: {
					verification: "verified",
					ids: ["lift-1"],
					passages: [{ id: "lift-1", at: "soon" }],
				},
			},
		});

		expect((await resolveJourneyContext(badTime, now)).ok).toBe(false);
		expect(
			(await resolveJourneyContext(context({ originId: " " }), now)).ok,
		).toBe(false);
	});

	it("does not query the status data for a route verified with no elevator", async () => {
		const fetchMock = stubRows([]);

		const result = await resolveJourneyContext(
			context({
				route: {
					label: "Bus 91",
					decision: "kept",
					elevators: { verification: "verified", ids: [] },
				},
			}),
			now,
		);

		expect(result.ok).toBe(true);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("accepts an unverified route without querying", async () => {
		const fetchMock = stubRows([]);

		const result = await resolveJourneyContext(
			context({
				route: {
					label: "Line 4",
					decision: "switched",
					previousLabel: "Line 14",
					elevators: { verification: "unverified" },
				},
			}),
			now,
		);

		expect(result.ok).toBe(true);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it.each([
		["a non-object", "nope"],
		["a missing origin", context({ origin: undefined })],
		["an invalid timestamp", context({ departAt: "tomorrow" })],
		[
			"an arrival before the departure",
			context({ arriveAt: "2026-12-05T12:00:00Z" }),
		],
		["a date without time", context({ arriveAt: "2026-12-05" })],
		[
			"an unknown decision",
			context({
				route: {
					label: "A",
					decision: "maybe",
					elevators: { verification: "unverified" },
				},
			}),
		],
		[
			"a switch without previous route",
			context({
				route: {
					label: "A",
					decision: "switched",
					elevators: { verification: "unverified" },
				},
			}),
		],
		[
			"verified without ids",
			context({
				route: {
					label: "A",
					decision: "kept",
					elevators: { verification: "verified" },
				},
			}),
		],
		[
			"more than 20 ids",
			context({
				route: {
					label: "A",
					decision: "kept",
					elevators: {
						verification: "verified",
						ids: Array.from({ length: 21 }, (_, i) => `lift-${i}`),
					},
				},
			}),
		],
	])("rejects %s", async (_name, raw) => {
		const fetchMock = stubRows([row({})]);

		const result = await resolveJourneyContext(raw, now);

		expect(result.ok).toBe(false);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("rejects an unknown elevator id", async () => {
		stubRows([row({ id: "lift-1" })]);

		const result = await resolveJourneyContext(context(), now);

		expect(result.ok).toBe(false);
	});
});

describe("buildSystemPrompt", () => {
	afterEach(() => vi.unstubAllGlobals());

	it("asks which journey is meant when there is no journey context", () => {
		expect(buildSystemPrompt()).toContain("which journey");
	});

	it("presents the route, decision and preference as user-provided, with verified statuses", async () => {
		stubRows([
			row({ id: "lift-1" }),
			row({ id: "lift-2", reported_at: hoursAgo(30) }),
		]);
		const result = await resolveJourneyContext(
			context({
				route: {
					label: "Line 14 then RER A",
					decision: "switched",
					previousLabel: "Line 1",
					elevators: { verification: "verified", ids: ["lift-1", "lift-2"] },
				},
			}),
			now,
		);
		if (!result.ok) throw new Error("context should resolve");

		const prompt = buildSystemPrompt(result.journey);

		expect(prompt).toContain("Line 14 then RER A");
		expect(prompt).toContain("switched");
		expect(prompt).toContain("Line 1");
		expect(prompt).toContain("step-free");
		expect(prompt).toContain("provided by the user");
		expect(prompt).toContain("lift-1");
		expect(prompt).toContain("working");
		expect(prompt).toContain("no_recent_data");
	});

	it("says a verified empty route needs no elevator", async () => {
		const result = await resolveJourneyContext(
			context({
				route: {
					label: "Bus 91",
					decision: "kept",
					elevators: { verification: "verified", ids: [] },
				},
			}),
			now,
		);
		if (!result.ok) throw new Error("context should resolve");

		expect(buildSystemPrompt(result.journey)).toContain("needs no elevator");
	});

	it("forbids calling an unverified route clear", async () => {
		const result = await resolveJourneyContext(
			context({
				route: {
					label: "Line 4",
					decision: "planned",
					elevators: { verification: "unverified" },
				},
			}),
			now,
		);
		if (!result.ok) throw new Error("context should resolve");

		const prompt = buildSystemPrompt(result.journey);

		expect(prompt).toContain("cannot confirm which elevators");
		expect(prompt).toContain("never say the route is clear");
	});
});

describe("journeyTraceMetadata", () => {
	it("records that a context was attached without any place name or route label", async () => {
		stubRows([row({ id: "lift-1" }), row({ id: "lift-2" })]);
		const result = await resolveJourneyContext(context(), now);
		if (!result.ok) throw new Error("context should resolve");

		const metadata = journeyTraceMetadata(result.journey);
		const serialized = JSON.stringify(metadata);

		expect(metadata).toMatchObject({
			journeyContext: "attached",
			journeyDecision: "planned",
			journeyDependencyCount: "2",
		});
		expect(serialized).not.toContain("Gare de Lyon");
		expect(serialized).not.toContain("La Défense");
		expect(serialized).not.toContain("Line 14");
		vi.unstubAllGlobals();
	});

	it("records that no context was attached", () => {
		expect(journeyTraceMetadata(undefined)).toEqual({ journeyContext: "none" });
	});
});
