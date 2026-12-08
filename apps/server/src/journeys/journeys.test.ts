import { afterEach, describe, expect, it, vi } from "vitest";

import { app } from "../index";
import { combine, hoursAheadFor, type JourneyRisk } from "./journeys";

const now = new Date("2026-12-05T14:10:00Z");
const madeAt = Math.floor(new Date("2026-12-05T13:50:00Z").getTime() / 1000);

describe("hoursAheadFor", () => {
	it("counts the hours from the current hour to the requested hour", () => {
		expect(hoursAheadFor(new Date("2026-12-05T14:40:00Z"), now)).toBe(0);
		expect(hoursAheadFor(new Date("2026-12-06T08:00:00Z"), now)).toBe(18);
	});

	it("rejects the past, 24 hours ahead and later, and an invalid date", () => {
		expect(
			hoursAheadFor(new Date("2026-12-05T10:00:00Z"), now),
		).toBeUndefined();
		expect(
			hoursAheadFor(new Date("2026-12-06T14:00:00Z"), now),
		).toBeUndefined();
		expect(hoursAheadFor(new Date("tomorrow"), now)).toBeUndefined();
	});
});

describe("combine", () => {
	it("multiplies each band across the elevators of a journey", () => {
		const journey = combine([
			{ low: 0.9, median: 0.9, high: 1 },
			{ low: 0.5, median: 0.5, high: 0.6 },
		]);

		expect(journey.low).toBeCloseTo(0.45);
		expect(journey.median).toBeCloseTo(0.45);
		expect(journey.high).toBeCloseTo(0.6);
	});
});

describe("POST /journeys/risk", () => {
	const forecastRows = [
		{ id: "lift-a", made_at_ts: madeAt, low: 0.8, median: 0.9, high: 1 },
		{ id: "lift-b", made_at_ts: madeAt, low: 0.4, median: 0.5, high: 0.6 },
	];

	const stubForecasts = (rows: Record<string, unknown>[]) => {
		const fetchMock = vi.fn(
			async (_input: string | URL | Request) =>
				new Response(rows.map((row) => `${JSON.stringify(row)}\n`).join("")),
		);
		vi.stubGlobal("fetch", fetchMock);
		return fetchMock;
	};

	const post = (body: unknown) =>
		app.request("/journeys/risk", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(body),
		});

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it("reads the stored forecast of each elevator at the hour and combines them", async () => {
		vi.useFakeTimers({ now, toFake: ["Date"] });
		const fetchMock = stubForecasts(forecastRows);

		const res = await post({
			elevatorIds: ["lift-a", "lift-b"],
			at: "2026-12-06T09:00:00Z",
		});
		const body = (await res.json()) as JourneyRisk;

		const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
		expect(url.searchParams.get("param_hour")).toBe(
			String(new Date("2026-12-06T09:00:00Z").getTime() / 1000),
		);
		expect(url.searchParams.get("param_freshSince")).toBe(
			String(new Date("2026-12-04T14:10:00Z").getTime() / 1000),
		);
		expect(res.status).toBe(200);
		expect(body).toMatchObject({
			source: "forecasts",
			at: "2026-12-06T09:00:00.000Z",
			hoursAhead: 19,
			unverified: [],
			journey: { low: 0.32, median: 0.45, high: 0.6 },
			label: "unavailable",
		});
		expect(body.elevators).toEqual([
			{
				id: "lift-a",
				low: 0.8,
				median: 0.9,
				high: 1,
				label: "likely_available",
				madeAt: "2026-12-05T13:50:00.000Z",
			},
			{
				id: "lift-b",
				low: 0.4,
				median: 0.5,
				high: 0.6,
				label: "uncertain",
				madeAt: "2026-12-05T13:50:00.000Z",
			},
		]);
	});

	it("marks an elevator without a fresh forecast as unverified, never available", async () => {
		vi.useFakeTimers({ now, toFake: ["Date"] });
		stubForecasts(forecastRows.slice(0, 1));

		const res = await post({
			elevatorIds: ["lift-a", "lift-ghost"],
			at: "2026-12-06T09:00:00Z",
		});
		const body = (await res.json()) as JourneyRisk;

		expect(res.status).toBe(200);
		expect(body.unverified).toEqual(["lift-ghost"]);
		expect(body.label).toBe("unverified");
		expect(body.elevators).toHaveLength(1);
	});

	it("returns no journey band when no elevator has a forecast", async () => {
		vi.useFakeTimers({ now, toFake: ["Date"] });
		stubForecasts([]);

		const res = await post({
			elevatorIds: ["lift-ghost"],
			at: "2026-12-06T09:00:00Z",
		});

		expect(res.status).toBe(200);
		expect(await res.json()).toMatchObject({
			journey: null,
			label: "unverified",
			unverified: ["lift-ghost"],
		});
	});

	it("returns 400 when the hour is outside the next 24 hours", async () => {
		vi.useFakeTimers({ now, toFake: ["Date"] });
		const fetchMock = stubForecasts(forecastRows);

		const res = await post({
			elevatorIds: ["lift-a"],
			at: "2026-12-07T09:00:00Z",
		});

		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ error: "at_out_of_range" });
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("returns 400 for an invalid request", async () => {
		const noIds = await post({ elevatorIds: [], at: "2026-12-06T09:00:00Z" });
		const noBody = await app.request("/journeys/risk", { method: "POST" });

		expect(noIds.status).toBe(400);
		expect(await noIds.json()).toEqual({ error: "invalid_request" });
		expect(noBody.status).toBe(400);
	});

	it("returns 502 when the forecasts can't be read", async () => {
		vi.useFakeTimers({ now, toFake: ["Date"] });
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => new Response("down", { status: 503 })),
		);

		const res = await post({
			elevatorIds: ["lift-a"],
			at: "2026-12-06T09:00:00Z",
		});

		expect(res.status).toBe(502);
		expect(await res.json()).toEqual({ error: "forecast_unavailable" });
	});
});
