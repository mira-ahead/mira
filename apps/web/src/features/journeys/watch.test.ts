import type { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", () => ({
	api: { routes: { $url: () => new URL("http://localhost/routes") } },
}));
vi.mock("@/features/elevators/api/get-elevators", () => ({
	elevatorQueryOptions: (id: string) => ({ queryKey: ["elevators", id] }),
}));
vi.mock("@/features/forecast/api/get-forecast", () => ({
	forecastQueryOptions: (id: string) => ({ queryKey: ["forecast", id] }),
}));

import {
	arrivalWarning,
	journeyHeadline,
	statusMessage,
} from "./status-message";
import type { SavedJourney } from "./store";
import { watchJourney } from "./watch";

const at = "2026-12-05T08:11:00.000Z";
const future = new Date(Date.now() + 3_600_000).toISOString();

const journeyWith = (route: unknown): SavedJourney => ({
	id: "j",
	from: { id: "a", name: "A" },
	to: { id: "b", name: "B" },
	departAt: at,
	arriveAt: future,
	savedAt: at,
	route,
});

const lift = { type: "elevator", from: "a", to: "a", at, elevatorId: "e1" };
const ride = { type: "ride", from: "a", to: "b", at, line: "14" };

const clientWith = (elevator: unknown, forecast: unknown): QueryClient =>
	({
		fetchQuery: async ({ queryKey }: { queryKey: string[] }) =>
			queryKey[0] === "elevators" ? elevator : forecast,
	}) as unknown as QueryClient;

describe("watchJourney verification", () => {
	it("is unverified when the route dependencies are unknown", async () => {
		const result = await watchJourney(
			clientWith({ state: "available", reportedAt: at }, { madeAt: at }),
			journeyWith({ id: "r", departAt: at, steps: [ride], elevators: ["e1"] }),
		);
		expect(result?.verification).toBe("unverified");
		expect(result?.watch).toBeNull();
	});

	it("is unverified when a check has no evidence", async () => {
		const result = await watchJourney(
			clientWith(null, {}),
			journeyWith({
				id: "r",
				departAt: at,
				steps: [lift, ride],
				elevators: ["e1"],
			}),
		);
		expect(result?.verification).toBe("unverified");
	});

	it("is unverified for a stale no_recent_data report without a forecast", async () => {
		const result = await watchJourney(
			clientWith(
				{ state: "no_recent_data", reportedAt: "2026-11-01T07:50:00.000Z" },
				{},
			),
			journeyWith({
				id: "r",
				departAt: at,
				steps: [lift, ride],
				elevators: ["e1"],
			}),
		);
		expect(result?.verification).toBe("unverified");
		expect(result?.watch).toBeNull();
	});

	it("is verified with evidence and no issue", async () => {
		const result = await watchJourney(
			clientWith(
				{ state: "available", reportedAt: at },
				{ label: "likely_available", median: 1, madeAt: at },
			),
			journeyWith({
				id: "r",
				departAt: at,
				steps: [lift, ride],
				elevators: ["e1"],
			}),
		);
		expect(result?.verification).toBe("verified");
	});

	it("checks an elevator step id missing from route.elevators", async () => {
		const result = await watchJourney(
			clientWith(
				{ state: "available", reportedAt: at },
				{ label: "likely_available", median: 1, madeAt: at },
			),
			journeyWith({
				id: "r",
				departAt: at,
				steps: [lift, ride],
				elevators: [],
			}),
		);
		expect(result?.verification).toBe("verified");
		expect(result?.freshness.reportedAt).toBe(at);
	});

	it("confirms an elevator-free route only when flagged", async () => {
		const result = await watchJourney(
			clientWith(null, {}),
			journeyWith({
				id: "r",
				departAt: at,
				steps: [ride],
				elevators: [],
				elevatorFree: true,
			}),
		);
		expect(result?.verification).toBe("elevator-free");
	});
});

describe("statusMessage", () => {
	const base = {
		checks: [],
		checkedAt: at,
		freshness: { reportedAt: null, forecastMadeAt: null },
		watch: null,
	};
	it("distinguishes a pending check, a failed check and an ended journey", () => {
		const query = { pending: null, isError: false, data: undefined };
		expect(journeyHeadline(query)).toMatch(/Checking/);
		expect(journeyHeadline({ ...query, isError: true })).toMatch(
			/couldn’t check/,
		);
		expect(journeyHeadline({ ...query, data: null })).toMatch(/ended/);
	});
	it("only promises elevator-free travel for an explicit elevator-free route", () => {
		const query = { pending: null, isError: false };
		expect(
			journeyHeadline({
				...query,
				data: { ...base, verification: "unverified" },
			}),
		).toMatch(/can’t confirm/);
		expect(
			journeyHeadline({
				...query,
				data: { ...base, verification: "elevator-free" },
			}),
		).toMatch(/won’t need/);
	});
	it("never reassures an unverified route", () => {
		const text = statusMessage({ ...base, verification: "unverified" });
		expect(text).toMatch(/can't verify/);
		expect(text).not.toMatch(/look fine/);
	});
	it("requires actual checks for reassurance and names elevator-free routes", () => {
		expect(statusMessage({ ...base, verification: "verified" })).not.toMatch(
			/likely to work/,
		);
		expect(statusMessage({ ...base, verification: "elevator-free" })).toMatch(
			/No elevator needed/,
		);
	});
});

describe("watchJourney with a reviewed alternative", () => {
	const now = new Date().toISOString();
	const alternative = {
		id: "alt",
		departAt: future,
		arriveAt: future,
		steps: [lift, ride],
		elevators: ["e1"],
	};
	const unconfirmed = journeyWith({
		id: "r",
		departAt: at,
		steps: [ride],
		elevators: ["e1"],
	});
	const fresh = clientWith(
		{ state: "working", reportedAt: now },
		{ label: "likely_available", median: 0.9, madeAt: now },
	);
	const serve = (routes: unknown[]) =>
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => ({ ok: true, json: async () => ({ routes }) })),
		);

	it("shows the reviewed alternative when the plan is only unconfirmed", async () => {
		serve([alternative]);
		const result = await watchJourney(fresh, unconfirmed, {
			routeId: "alt",
			departAt: future,
		});
		expect(result?.watch?.risk).toBeNull();
		expect(result?.watch?.better?.route.id).toBe("alt");
	});

	it("shows nothing when the reviewed alternative is no longer returned", async () => {
		serve([]);
		const result = await watchJourney(fresh, unconfirmed, {
			routeId: "alt",
			departAt: future,
		});
		expect(result?.watch).toBeNull();
	});

	it("searches on request when the dependencies are unknown", async () => {
		serve([alternative]);
		const result = await watchJourney(fresh, unconfirmed, undefined, true);
		expect(result?.verification).toBe("unverified");
		expect(result?.watch?.better?.route.id).toBe("alt");
	});
	it("does not search without a review when nothing is at risk", async () => {
		serve([alternative]);
		const result = await watchJourney(fresh, unconfirmed);
		expect(result?.watch).toBeNull();
	});
});

describe("pre-departure decision", () => {
	const now = new Date().toISOString();
	const route = {
		id: "metro",
		departAt: future,
		steps: [lift, ride],
		elevators: ["e1"],
	};
	const journey = journeyWith(route);
	const working = {
		state: "working",
		reportedAt: now,
		stationName: "Châtelet",
	};
	const down = { ...working, state: "out_of_service" };
	const forecast = { label: "likely_available", madeAt: now };
	const serve = (routes: unknown[]) =>
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => ({ ok: true, json: async () => ({ routes }) })),
		);
	it("distinguishes reports, forecasts and data gaps", async () => {
		serve([]);
		for (const [report, prediction, expected] of [
			[working, {}, /reported working.*No forecast/],
			[working, forecast, /likely to work/],
			[
				working,
				{ ...forecast, label: "unavailable" },
				/forecast to be out of service/,
			],
			[down, forecast, /reported out of service/],
			[null, {}, /Missing or outdated/],
			[
				working,
				{ ...forecast, madeAt: new Date(Date.now() - 90000000).toISOString() },
				/outdated/,
			],
		] as const) {
			const data = await watchJourney(clientWith(report, prediction), journey);
			expect(data && statusMessage(data)).toMatch(expected);
		}
	});
	it("summarizes the evidence for the next journey", async () => {
		serve([]);
		for (const [report, prediction, expected] of [
			[working, forecast, /likely to work/],
			[working, {}, /forecast is missing/],
			[null, {}, /incomplete/],
			[working, { ...forecast, label: "uncertain" }, /uncertain/],
			[working, { ...forecast, label: "unavailable" }, /outage is forecast/],
			[down, forecast, /outage was reported/],
			[{ ...down, reportedAt: "2020-01-01T00:00:00Z" }, forecast, /outdated/],
		] as const) {
			const data = await watchJourney(clientWith(report, prediction), journey);
			const risk = data?.watch?.risk;
			expect(
				journeyHeadline({
					data,
					isError: false,
					pending: risk ? { risk, reopened: false } : null,
				}),
			).toMatch(expected);
		}
	});
	it("only offers verified alternatives and preserves the outage when none remain", async () => {
		const bus = {
			...route,
			id: "bus",
			steps: [{ ...ride, line: "29" }],
			elevatorFree: true,
			elevators: [],
		};
		const unknown = { ...bus, elevatorFree: undefined };
		const departed = {
			...bus,
			departAt: new Date(Date.now() - 60000).toISOString(),
		};
		for (const candidate of [unknown, departed, bus]) {
			serve([candidate]);
			const data = await watchJourney(clientWith(down, {}), journey);
			expect(data?.watch?.risk?.elevatorId).toBe("e1");
			const risk = data?.watch?.risk;
			if (!risk) throw new Error("Missing outage");
			const query = {
				data,
				isError: false,
				pending: { risk, reopened: false },
			};
			expect(journeyHeadline(query)).toMatch(
				candidate === bus ? /alternative/ : /outage/,
			);
			expect(journeyHeadline({ ...query, pending: null })).toMatch(/kept/);
			expect(
				journeyHeadline({ ...query, pending: { risk, reopened: true } }),
			).toMatch(/increased/);
			expect(journeyHeadline({ ...query, isError: true })).toMatch(
				/couldn’t check/,
			);
			expect(data?.watch?.better?.route.id).toBe(
				candidate === bus ? "bus" : undefined,
			);
		}
	});
	it("rejects a working report alone on the alternative, including a reviewed link", async () => {
		const alternative = {
			...route,
			id: "alt",
			steps: [
				{ ...lift, elevatorId: "e2" },
				{ ...ride, line: "7" },
			],
			elevators: ["e2"],
		};
		serve([alternative]);
		const client = {
			fetchQuery: async ({ queryKey: [kind, id] }: { queryKey: string[] }) =>
				kind === "forecast" ? {} : id === "e1" ? down : working,
		} as unknown as QueryClient;
		for (const reviewed of [undefined, { routeId: "alt", departAt: future }]) {
			const result = await watchJourney(client, journey, reviewed);
			expect(result?.watch?.better).toBeNull();
		}
	});
});

describe("alternative search", () => {
	const time = (minutes: number) =>
		new Date(Date.parse(future) + minutes * 60000).toISOString();
	const arriveBy = time(30);
	const plan = {
		...journeyWith({
			id: "metro",
			departAt: future,
			steps: [lift, ride],
			elevators: ["e1"],
		}),
		departAt: future,
		arriveAt: time(24),
		arriveBy,
	};
	const client = clientWith(
		{ state: "out_of_service", reportedAt: new Date().toISOString() },
		{},
	);
	const bus = (start: number, end: number) => ({
		id: `bus-${end}`,
		departAt: time(start),
		arriveAt: time(end),
		steps: [{ ...ride, line: "29" }],
		elevators: [],
		elevatorFree: true,
	});
	const ok = (routes: unknown[]) => Response.json({ routes });
	const unavailable = () => new Response(null, { status: 503 });
	it("searches to the requested deadline and ranks an exact arrival ahead of later departures", async () => {
		const fetch = vi.fn(async (url: URL) =>
			url.searchParams.has("arriveBy") ? ok([bus(0, 30)]) : ok([bus(8, 35)]),
		);
		vi.stubGlobal("fetch", fetch);
		const result = await watchJourney(client, plan);
		expect(fetch.mock.calls[0]?.[0].searchParams.get("arriveBy")).toBe(
			arriveBy,
		);
		expect(result?.watch?.better?.route.id).toBe("bus-30");
		expect(arrivalWarning(time(30), arriveBy)).toBeNull();
	});
	it("shows the smallest overrun and keeps the original deadline separate from the route arrival", async () => {
		vi.stubGlobal("fetch", async () => ok([bus(10, 40), bus(5, 35)]));
		const result = await watchJourney(client, plan);
		expect(result?.watch?.better?.route.id).toBe("bus-35");
		expect(arrivalWarning(time(35), arriveBy)).toContain(
			"5 min after your requested arrival",
		);
		expect(arrivalWarning(time(35))).toBeNull();
	});
	it("keeps the outage when both searches fail and distinguishes a successful empty retry", async () => {
		vi.stubGlobal("fetch", async () => unavailable());
		const failed = await watchJourney(client, plan);
		expect(failed?.watch).toMatchObject({
			alternativesFailed: true,
			risk: { elevatorId: "e1" },
			better: null,
		});
		vi.stubGlobal("fetch", async () => ok([]));
		expect((await watchJourney(client, plan))?.watch).toMatchObject({
			alternativesFailed: false,
			better: null,
		});
	});
	it("retains a verified option from a partial response but never treats a partial empty result as complete", async () => {
		for (const routes of [[], [bus(0, 30)]]) {
			vi.stubGlobal("fetch", async (url: URL) =>
				url.searchParams.has("arriveBy")
					? ok(routes)
					: Promise.reject(new Error("offline")),
			);
			const result = await watchJourney(client, plan);
			expect(result?.watch?.alternativesFailed).toBe(routes.length === 0);
			expect(result?.watch?.better?.route.id).toBe(routes[0]?.id);
		}
	});
	it("keeps retry available for a reviewed route when the plan has no confirmed risk", async () => {
		vi.stubGlobal("fetch", async () => unavailable());
		const result = await watchJourney(clientWith(null, {}), plan, {
			routeId: "bus-30",
			departAt: future,
		});
		expect(result?.watch).toMatchObject({
			risk: null,
			better: null,
			alternativesFailed: true,
		});
	});
});
