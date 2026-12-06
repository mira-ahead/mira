import { afterEach, describe, expect, it, vi } from "vitest";

import { isWithinNext24Hours, startOfHour, toLabel } from "./forecasts";
import { app } from "./index";

describe("toLabel", () => {
	it("is likely_available from 0.8", () => {
		expect(toLabel(0.8)).toBe("likely_available");
		expect(toLabel(1)).toBe("likely_available");
	});

	it("is uncertain from 0.5 up to 0.8", () => {
		expect(toLabel(0.5)).toBe("uncertain");
		expect(toLabel(0.79)).toBe("uncertain");
	});

	it("is unavailable under 0.5", () => {
		expect(toLabel(0.49)).toBe("unavailable");
		expect(toLabel(0)).toBe("unavailable");
	});
});

describe("startOfHour", () => {
	it("drops the minutes and seconds", () => {
		const hour = startOfHour(new Date("2026-12-06T08:10:42Z"));

		expect(hour.toISOString()).toBe("2026-12-06T08:00:00.000Z");
	});
});

describe("isWithinNext24Hours", () => {
	const now = new Date("2026-12-05T14:40:00Z");

	it("accepts tomorrow at 8:10", () => {
		expect(isWithinNext24Hours(new Date("2026-12-06T08:10:00Z"), now)).toBe(
			true,
		);
	});

	it("accepts the current hour", () => {
		expect(isWithinNext24Hours(new Date("2026-12-05T14:05:00Z"), now)).toBe(
			true,
		);
	});

	it("rejects a time before the current hour", () => {
		expect(isWithinNext24Hours(new Date("2026-12-05T13:59:00Z"), now)).toBe(
			false,
		);
	});

	it("rejects 24 hours ahead or more", () => {
		expect(isWithinNext24Hours(new Date("2026-12-06T14:40:00Z"), now)).toBe(
			false,
		);
		expect(isWithinNext24Hours(new Date("2026-12-08T14:40:00Z"), now)).toBe(
			false,
		);
	});
});

describe("GET /elevators/:id/forecast", () => {
	const now = new Date("2026-12-05T14:40:00Z");
	const madeAt = Date.parse("2026-12-05T13:11:41Z") / 1000;
	const firstHour = Date.parse("2026-12-05T14:00:00Z") / 1000;
	const eightTomorrow = 18;

	const run = (overrides: Record<number, Record<string, number>> = {}) =>
		Array.from({ length: 24 }, (_, index) => ({
			made_at_ts: madeAt,
			hour_ts: firstHour + index * 3600,
			low: 0.5,
			median: 0.9,
			high: 1,
			...overrides[index],
		}));

	const stubRows = (rows: Record<string, unknown>[]) => {
		const fetchMock = vi.fn(
			async () =>
				new Response(rows.map((r) => `${JSON.stringify(r)}\n`).join("")),
		);
		vi.stubGlobal("fetch", fetchMock);
		return fetchMock;
	};

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	it("returns the 8:00 hour of the latest run for tomorrow at 8:10", async () => {
		vi.useFakeTimers({ now, toFake: ["Date"] });
		stubRows(
			run({ [eightTomorrow]: { low: 0.4, median: 0.6400000047, high: 0.8 } }),
		);

		const res = await app.request(
			"/elevators/lift-1/forecast?at=2026-12-06T08:10:00Z",
		);
		const body = (await res.json()) as {
			hours: { hour: string }[];
			[key: string]: unknown;
		};

		expect(res.status).toBe(200);
		expect(body).toMatchObject({
			elevatorId: "lift-1",
			madeAt: "2026-12-05T13:11:41.000Z",
			at: "2026-12-06T08:10:00.000Z",
			low: 0.4,
			median: 0.64,
			high: 0.8,
			label: "uncertain",
		});
		expect(body.hours).toHaveLength(24);
		expect(body.hours[eightTomorrow]?.hour).toBe("2026-12-06T08:00:00.000Z");
	});

	it("defaults at to now", async () => {
		vi.useFakeTimers({ now, toFake: ["Date"] });
		stubRows(run());

		const res = await app.request("/elevators/lift-1/forecast");

		expect(res.status).toBe(200);
		expect(await res.json()).toMatchObject({
			at: "2026-12-05T14:40:00.000Z",
			label: "likely_available",
		});
	});

	it("returns 400 when at is in 3 days, without querying ClickHouse", async () => {
		vi.useFakeTimers({ now, toFake: ["Date"] });
		const fetchMock = stubRows(run());

		const res = await app.request(
			"/elevators/lift-1/forecast?at=2026-12-08T14:40:00Z",
		);

		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ error: "at_out_of_range" });
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("returns 400 when at is not a date", async () => {
		vi.useFakeTimers({ now, toFake: ["Date"] });
		stubRows(run());

		const res = await app.request("/elevators/lift-1/forecast?at=tomorrow");

		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ error: "at_out_of_range" });
	});

	it("returns 404 for an elevator without a forecast", async () => {
		vi.useFakeTimers({ now, toFake: ["Date"] });
		stubRows([]);

		const res = await app.request("/elevators/unknown/forecast");

		expect(res.status).toBe(404);
		expect(await res.json()).toEqual({ error: "forecast_not_found" });
	});

	it("returns 400 when the latest run does not cover the hour", async () => {
		vi.useFakeTimers({ now, toFake: ["Date"] });
		stubRows(run().slice(0, 12));

		const res = await app.request(
			"/elevators/lift-1/forecast?at=2026-12-06T08:10:00Z",
		);

		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ error: "at_out_of_range" });
	});
});
