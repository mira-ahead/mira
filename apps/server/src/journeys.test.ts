import { afterEach, describe, expect, it, vi } from "vitest";

import app from "./index";
import { buildSeries, combine, horizonFor, type JourneyRisk } from "./journeys";

const now = new Date("2026-12-05T14:10:00Z");
const nowTs = now.getTime() / 1000;
const hourStart = Math.floor(nowTs / 3600) * 3600;
const hoursAgo = (hours: number) => hourStart - hours * 3600 + 600;

describe("horizonFor", () => {
	it("counts the hours from now to the requested hour", () => {
		expect(horizonFor(new Date("2026-12-06T08:00:00Z"), now)).toBe(18);
		expect(horizonFor(new Date("2026-12-06T09:30:00Z"), now)).toBe(19);
	});

	it("rejects the current hour, the past and more than 48 hours", () => {
		expect(horizonFor(new Date("2026-12-05T14:40:00Z"), now)).toBeUndefined();
		expect(horizonFor(new Date("2026-12-05T10:00:00Z"), now)).toBeUndefined();
		expect(horizonFor(new Date("2026-12-07T15:00:00Z"), now)).toBeUndefined();
	});

	it("rejects an invalid date", () => {
		expect(horizonFor(new Date("tomorrow"), now)).toBeUndefined();
	});
});

describe("buildSeries", () => {
	it("carries the last known value forward, one value per hour", () => {
		const series = buildSeries(
			[
				{ id: "a", ts: hoursAgo(3), status: "available" },
				{ id: "a", ts: hoursAgo(1), status: "notavailable" },
			],
			nowTs,
		);

		expect(series).toEqual([{ id: "a", series: [1, 1, 0, 0] }]);
	});

	it("ignores unknown readings and keeps the previous value", () => {
		const series = buildSeries(
			[
				{ id: "a", ts: hoursAgo(2), status: "available" },
				{ id: "a", ts: hoursAgo(1), status: "unknown" },
			],
			nowTs,
		);

		expect(series).toEqual([{ id: "a", series: [1, 1, 1] }]);
	});

	it("skips an elevator without a known reading in the last 24 hours", () => {
		const series = buildSeries(
			[
				{ id: "stale", ts: hoursAgo(30), status: "available" },
				{ id: "never", ts: hoursAgo(1), status: "unknown" },
			],
			nowTs,
		);

		expect(series).toEqual([]);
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
	const medians: Record<string, number> = { "lift-a": 0.9, "lift-b": 0.5 };

	const stubServices = (
		readings: Record<string, unknown>[],
		timestral?: (body: {
			items: { id: string }[];
			horizon: number;
		}) => Response,
	) => {
		const fetchMock = vi.fn(
			async (input: string | URL | Request, init?: RequestInit) => {
				const url =
					typeof input === "string"
						? input
						: input instanceof URL
							? input.href
							: input.url;
				if (url.startsWith("http://timestral.test")) {
					const body = JSON.parse(String(init?.body));
					return (
						timestral?.(body) ??
						new Response(
							JSON.stringify({
								items: body.items.map((item: { id: string }) => {
									const median = medians[item.id] ?? 0.7;
									return {
										id: item.id,
										low: Array(body.horizon).fill(median - 0.1),
										median: Array(body.horizon).fill(median),
										high: Array(body.horizon).fill(Math.min(1, median + 0.1)),
									};
								}),
							}),
						)
					);
				}
				return new Response(
					readings.map((row) => `${JSON.stringify(row)}\n`).join(""),
				);
			},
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

	const readings = [
		{ id: "lift-a", ts: hoursAgo(5), status: "available" },
		{ id: "lift-b", ts: hoursAgo(5), status: "available" },
		{ id: "lift-b", ts: hoursAgo(2), status: "notavailable" },
	];

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it("runs Timestral live for the chosen hour and combines the elevators", async () => {
		vi.useFakeTimers({ now, toFake: ["Date"] });
		const fetchMock = stubServices(readings);

		const res = await post({
			elevatorIds: ["lift-a", "lift-b"],
			at: "2026-12-06T09:00:00Z",
		});
		const body = (await res.json()) as JourneyRisk;

		const timestralCall = fetchMock.mock.calls.find(([input]) =>
			String(input).startsWith("http://timestral.test"),
		);
		const sent = JSON.parse(String(timestralCall?.[1]?.body));
		const headers = timestralCall?.[1]?.headers as Record<string, string>;

		expect(res.status).toBe(200);
		expect(sent.horizon).toBe(19);
		expect(sent.items.map((item: { id: string }) => item.id)).toEqual([
			"lift-a",
			"lift-b",
		]);
		expect(headers["Authorization"]).toBe("Bearer test-not-a-real-token");
		expect(body).toMatchObject({
			source: "live",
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
			},
			{ id: "lift-b", low: 0.4, median: 0.5, high: 0.6, label: "uncertain" },
		]);
	});

	it("marks an elevator without recent data as unverified, never available", async () => {
		vi.useFakeTimers({ now, toFake: ["Date"] });
		stubServices(readings);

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

	it("does not call Timestral when no elevator has recent data", async () => {
		vi.useFakeTimers({ now, toFake: ["Date"] });
		const fetchMock = stubServices([]);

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
		expect(fetchMock).toHaveBeenCalledOnce();
	});

	it("returns 400 when the hour is outside the next 48 hours", async () => {
		vi.useFakeTimers({ now, toFake: ["Date"] });
		const fetchMock = stubServices(readings);

		const res = await post({
			elevatorIds: ["lift-a"],
			at: "2026-12-09T09:00:00Z",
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

	it("returns 502 when Timestral is unavailable", async () => {
		vi.useFakeTimers({ now, toFake: ["Date"] });
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		stubServices(readings, () => new Response("down", { status: 503 }));

		const res = await post({
			elevatorIds: ["lift-a"],
			at: "2026-12-06T09:00:00Z",
		});

		expect(res.status).toBe(502);
		expect(await res.json()).toEqual({ error: "forecast_unavailable" });
	});
});
