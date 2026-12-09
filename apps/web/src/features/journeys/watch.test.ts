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

import { statusMessage } from "./status-message";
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
		checkedAt: at,
		freshness: { reportedAt: null, forecastMadeAt: null },
		watch: null,
	};
	it("never reassures an unverified route", () => {
		const text = statusMessage({ ...base, verification: "unverified" });
		expect(text).toMatch(/can't verify/);
		expect(text).not.toMatch(/look fine/);
	});
	it("reassures only verified routes and names elevator-free ones", () => {
		expect(statusMessage({ ...base, verification: "verified" })).toMatch(
			/look fine/,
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
		departAt: at,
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
			departAt: at,
		});
		expect(result?.watch?.risk).toBeNull();
		expect(result?.watch?.better?.route.id).toBe("alt");
	});

	it("shows nothing when the reviewed alternative is no longer returned", async () => {
		serve([]);
		const result = await watchJourney(fresh, unconfirmed, {
			routeId: "alt",
			departAt: at,
		});
		expect(result?.watch).toBeNull();
	});

	it("does not search without a review when nothing is at risk", async () => {
		serve([alternative]);
		const result = await watchJourney(fresh, unconfirmed);
		expect(result?.watch).toBeNull();
	});
});
