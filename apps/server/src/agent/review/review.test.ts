import { describe, expect, it, vi } from "vitest";

import {
	DEMO_JOURNEY,
	DEMO_NOW,
	type DemoScenario,
	demoDeps,
} from "./fixtures/demo-scenario";
import { reviewJourney } from "./review";
import type { ReviewDeps } from "./types";

const run = (scenario: DemoScenario, overrides: Partial<ReviewDeps> = {}) => {
	const deps = demoDeps(scenario);
	const spied = {
		...deps,
		routeAgent: vi.fn(deps.routeAgent),
		critic: vi.fn(deps.critic),
		findRoutes: vi.fn(deps.findRoutes),
		...overrides,
	};
	return { spied, result: reviewJourney(DEMO_JOURNEY, spied, DEMO_NOW) };
};

describe("review: Châtelet → Gare de Lyon demo scenario", () => {
	it("keeps a journey with sufficient evidence and no issue, without agents", async () => {
		const { spied, result } = run("keep");

		const review = await result;

		expect(review.outcome).toBe("keep");
		expect(review.nextAction).toBe("keep_current_plan");
		expect(review.steps).toEqual({ routeAgent: false, critic: false });
		expect(spied.routeAgent).not.toHaveBeenCalled();
		expect(spied.critic).not.toHaveBeenCalled();
		expect(spied.findRoutes).not.toHaveBeenCalled();
	});

	it("sends a known outage with a verified alternative to the comparison", async () => {
		const { result } = run("compare");

		const review = await result;

		expect(review.outcome).toBe("review_alternative");
		expect(review.nextAction).toBe("open_comparison");
		expect(review.steps).toEqual({ routeAgent: true, critic: true });
		expect(review.plan.elevators.find((e) => e.atRisk)?.station).toBe(
			"Gare de Lyon",
		);
		expect(review.alternative).toMatchObject({
			id: "1-20261208T085000",
			label: "Line 1",
			departShiftMinutes: -10,
			arriveShiftMinutes: 0,
			riskyElevators: 0,
			avoids: ["Gare de Lyon"],
		});
	});

	it("is uncertain when the evidence is missing or stale, and never says keep", async () => {
		const { spied, result } = run("uncertain");

		const review = await result;

		expect(review.outcome).toBe("uncertain");
		expect(review.nextAction).toBe("check_before_leaving");
		expect(review.uncertainty).toEqual(
			expect.arrayContaining(["stale_report", "missing_forecast"]),
		);
		expect(review.alternative).toBeUndefined();
		expect(spied.critic).not.toHaveBeenCalled();
	});

	it("does not recommend a tempting alternative whose evidence is insufficient", async () => {
		const { spied, result } = run("tempting");

		const review = await result;

		expect(review.outcome).toBe("uncertain");
		expect(review.alternative).toBeUndefined();
		expect(review.uncertainty).toContain("no_verified_alternative");
		expect(spied.critic).not.toHaveBeenCalled();
	});
});

describe("review: the server decides", () => {
	it("rejects a Critic that names an id which was not an eligible option", async () => {
		const { result } = run("compare", {
			critic: async () => ({
				chosenId: "tempting-route",
				reason: "clear_gain",
			}),
		});

		const review = await result;

		expect(review.outcome).toBe("uncertain");
		expect(review.alternative).toBeUndefined();
	});

	it("does not recommend anything when the Critic chooses none", async () => {
		const { result } = run("compare", {
			critic: async () => ({ chosenId: null, reason: "trade_off_too_large" }),
		});

		const review = await result;
		expect(review.outcome).toBe("uncertain");
		expect(review.uncertainty).toContain("trade_off_too_large");
		expect(review.uncertainty).not.toContain("no_verified_alternative");
	});

	it("is uncertain, not recommended, when the Critic fails", async () => {
		const { result } = run("compare", {
			critic: async () => {
				throw new Error("model down");
			},
		});

		const review = await result;

		expect(review.outcome).toBe("uncertain");
		expect(review.uncertainty).toContain("review_unavailable");
	});

	it("falls back to the same-arrival search when the Route Agent fails", async () => {
		const findRoutes = vi.fn(demoDeps("compare").findRoutes);
		const { result } = run("compare", {
			routeAgent: async () => {
				throw new Error("model down");
			},
			findRoutes,
		});

		expect((await result).outcome).toBe("review_alternative");
		expect(findRoutes).toHaveBeenCalledTimes(1);
		expect(findRoutes.mock.calls[0]?.[2]).toEqual({
			arriveBy: new Date(DEMO_JOURNEY.context.arriveAt),
		});
	});

	it("bounds the search and keeps the arrival constraint and the step-free requirement", async () => {
		const findRoutes = vi.fn(demoDeps("compare").findRoutes);
		const { result } = run("compare", {
			routeAgent: async () => ({
				searches: [
					{ anchor: "arrive_by", shiftMinutes: 0 },
					{ anchor: "arrive_by", shiftMinutes: 0 },
					{ anchor: "arrive_by", shiftMinutes: 10 },
					{ anchor: "depart_at", shiftMinutes: 30 },
				],
			}),
			findRoutes,
		});

		await result;

		expect(findRoutes.mock.calls.length).toBeLessThanOrEqual(3);
		for (const [, , time] of findRoutes.mock.calls) {
			if ("arriveBy" in time) {
				expect(time.arriveBy.getTime()).toBeLessThanOrEqual(
					Date.parse(DEMO_JOURNEY.context.arriveAt),
				);
			} else {
				expect(time.departAt.getTime()).toBeGreaterThanOrEqual(
					DEMO_NOW.getTime(),
				);
			}
		}
	});

	it("never offers an alternative that arrives after the traveller's arrival time", async () => {
		const deps = demoDeps("compare");
		const [route] = await deps.findRoutes("a", "b", { arriveBy: DEMO_NOW });
		if (!route) throw new Error("fixture has no route");
		const { result } = run("compare", {
			findRoutes: async () => [
				{ ...route, arriveAt: "2026-12-08T08:45:00.000Z" },
			],
		});

		expect((await result).outcome).toBe("uncertain");
	});

	it("is uncertain when the saved journey has no place ids to search with", async () => {
		const deps = demoDeps("compare");
		const {
			originId: _o,
			destinationId: _d,
			...context
		} = DEMO_JOURNEY.context;
		const review = await reviewJourney(
			{ ...DEMO_JOURNEY, context },
			deps,
			DEMO_NOW,
		);

		expect(review.outcome).toBe("uncertain");
		expect(review.uncertainty).toContain("journey_context_incomplete");
	});

	it("does not treat a plan without passage times as clear", async () => {
		const deps = demoDeps("keep");
		const { route } = DEMO_JOURNEY.context;
		if (route.elevators.verification !== "verified") throw new Error("fixture");
		const { passages: _p, ...verified } = route.elevators;
		const review = await reviewJourney(
			{
				...DEMO_JOURNEY,
				context: {
					...DEMO_JOURNEY.context,
					route: { ...route, elevators: verified },
				},
			},
			deps,
			DEMO_NOW,
		);

		expect(review.outcome).not.toBe("keep");
		expect(review.uncertainty).toContain("passage_time_unknown");
	});

	it("is uncertain when the plan's dependencies are unverified", async () => {
		const deps = demoDeps("keep");
		const { route } = DEMO_JOURNEY.context;
		const review = await reviewJourney(
			{
				...DEMO_JOURNEY,
				context: {
					...DEMO_JOURNEY.context,
					route: { ...route, elevators: { verification: "unverified" } },
				},
			},
			deps,
			DEMO_NOW,
		);

		expect(review.outcome).toBe("uncertain");
		expect(review.uncertainty).toContain("dependencies_unverified");
	});

	it("flags contradictory reports and forecasts as uncertain", async () => {
		const deps = demoDeps("keep");
		const review = await reviewJourney(
			DEMO_JOURNEY,
			{
				...deps,
				readForecasts: async (stops) =>
					new Map(
						stops.map(({ id }) => [
							id,
							{
								label: "unavailable" as const,
								median: 0.1,
								madeAt: DEMO_NOW.toISOString(),
							},
						]),
					),
				findRoutes: async () => [],
			},
			DEMO_NOW,
		);

		expect(review.outcome).toBe("uncertain");
		expect(review.uncertainty).toContain("contradictory_evidence");
	});

	it("reads the elevators of each passage hour in parallel", async () => {
		const deps = demoDeps("keep");
		let inFlight = 0;
		let peak = 0;
		const slow = async <T>(value: T) => {
			inFlight += 1;
			peak = Math.max(peak, inFlight);
			await new Promise((resolve) => setTimeout(resolve, 5));
			inFlight -= 1;
			return value;
		};
		await reviewJourney(
			DEMO_JOURNEY,
			{
				...deps,
				readElevators: async (ids, now) =>
					slow(await deps.readElevators(ids, now)),
				readForecasts: async (stops, now) =>
					slow(await deps.readForecasts(stops, now)),
			},
			DEMO_NOW,
		);

		expect(peak).toBe(2);
	});
});

describe("review: a journey that is over", () => {
	it("says so without running the agents", async () => {
		const deps = demoDeps("compare");
		const routeAgent = vi.fn(deps.routeAgent);

		const review = await reviewJourney(
			DEMO_JOURNEY,
			{ ...deps, routeAgent },
			new Date("2026-12-09T00:00:00Z"),
		);

		expect(review.uncertainty).toEqual(["journey_over"]);
		expect(routeAgent).not.toHaveBeenCalled();
	});

	it("excludes the planned route by id, not by label", async () => {
		const deps = demoDeps("compare");
		const [route] = await deps.findRoutes("a", "b", { arriveBy: DEMO_NOW });
		if (!route) throw new Error("fixture has no route");
		const context = {
			...DEMO_JOURNEY.context,
			route: { ...DEMO_JOURNEY.context.route, id: route.id },
		};

		const review = await reviewJourney(
			{ ...DEMO_JOURNEY, context },
			deps,
			DEMO_NOW,
		);

		expect(review.outcome).toBe("uncertain");
	});
});

describe("review: stale evidence on the alternative", () => {
	const staleAt = new Date(DEMO_NOW.getTime() - 48 * 3_600_000).toISOString();

	it("does not recommend an alternative whose report and forecast are 48 h old", async () => {
		const deps = demoDeps("compare");
		const critic = vi.fn(deps.critic);

		const review = await reviewJourney(
			DEMO_JOURNEY,
			{
				...deps,
				critic,
				readElevators: async (ids, now) =>
					(await deps.readElevators(ids, now)).map((elevator) =>
						elevator.id === "demo:line-1-gare-de-lyon"
							? { ...elevator, reportedAt: staleAt }
							: elevator,
					),
				readForecasts: async (stops, now) => {
					const forecasts = await deps.readForecasts(stops, now);
					const stale = forecasts.get("demo:line-1-gare-de-lyon");
					if (stale)
						forecasts.set("demo:line-1-gare-de-lyon", {
							...stale,
							madeAt: staleAt,
						});
					return forecasts;
				},
			},
			DEMO_NOW,
		);

		expect(review.outcome).toBe("uncertain");
		expect(review.alternative).toBeUndefined();
		expect(critic).not.toHaveBeenCalled();
	});
});
