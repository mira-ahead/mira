import { afterEach, describe, expect, it, vi } from "vitest";

import app from "./index";

describe("GET /health", () => {
	it("returns 200 with status ok", async () => {
		const res = await app.request("/health");

		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ status: "ok" });
	});
});

describe("GET /health/clickhouse", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	const stubClickHouse = (response: () => Promise<Response>) => {
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		const fetchMock = vi.fn(response);
		vi.stubGlobal("fetch", fetchMock);
		return fetchMock;
	};

	it("returns 200 with status ok when SELECT 1 succeeds", async () => {
		const fetchMock = stubClickHouse(async () => new Response('{"1":1}\n'));

		const res = await app.request("/health/clickhouse");

		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ status: "ok" });
		expect(fetchMock).toHaveBeenCalledOnce();
	});

	it("returns 503 with status error when credentials are rejected", async () => {
		stubClickHouse(
			async () =>
				new Response(
					"Code: 516. DB::Exception: test: Authentication failed. (AUTHENTICATION_FAILED)",
					{ status: 403 },
				),
		);

		const res = await app.request("/health/clickhouse");

		expect(res.status).toBe(503);
		expect(await res.json()).toEqual({ status: "error" });
	});

	it("returns 503 with status error when ClickHouse is unreachable", async () => {
		stubClickHouse(async () => {
			throw new TypeError("fetch failed");
		});

		const res = await app.request("/health/clickhouse");

		expect(res.status).toBe(503);
		expect(await res.json()).toEqual({ status: "error" });
	});
});

describe("elevator routes", () => {
	const now = new Date("2026-12-05T12:00:00Z");
	const hoursAgo = (hours: number) =>
		Math.floor(now.getTime() / 1000) - hours * 3600;

	const row = (overrides: Record<string, unknown>) => ({
		id: "lift-1",
		station_id: "71426",
		station_name: "Barbès - Rochechouart",
		situation: "Quai ligne 2",
		direction: "Porte Dauphine",
		lat: 48.88,
		lon: 2.35,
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

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	it("GET /elevators maps each IDFM status to a state", async () => {
		vi.useFakeTimers({ now, toFake: ["Date"] });
		stubRows([
			row({ id: "working", status: "available" }),
			row({ id: "down", status: "notavailable", reason: "liftFailure" }),
			row({ id: "unknown", status: "unknown", reason: "/", state_since: null }),
			row({ id: "stale", status: "available", reported_at: hoursAgo(25) }),
		]);

		const res = await app.request("/elevators");
		const { elevators } = (await res.json()) as {
			elevators: { id: string; state: string; reason: string | null }[];
		};

		expect(res.status).toBe(200);
		expect(elevators.map((e) => [e.id, e.state, e.reason])).toEqual([
			["working", "working", null],
			["down", "out_of_service", "liftFailure"],
			["unknown", "no_recent_data", null],
			["stale", "no_recent_data", null],
		]);
	});

	it("GET /elevators/:id returns one elevator with ISO dates", async () => {
		vi.useFakeTimers({ now, toFake: ["Date"] });
		stubRows([row({})]);

		const res = await app.request("/elevators/lift-1");

		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({
			id: "lift-1",
			stationId: "71426",
			stationName: "Barbès - Rochechouart",
			situation: "Quai ligne 2",
			direction: "Porte Dauphine",
			location: { lat: 48.88, lon: 2.35 },
			state: "working",
			reason: null,
			stateSince: "2026-12-05T07:00:00.000Z",
			reportedAt: "2026-12-05T11:00:00.000Z",
		});
	});

	it("GET /elevators/:id passes an id with slashes and spaces as a query parameter", async () => {
		const fetchMock = stubRows([]);
		const id = "RATP:LiftEquipment:137045-SY-ASC-PBS_2_(Q2 / 4):LOC";

		await app.request(`/elevators/${encodeURIComponent(id)}`);

		const [url] = fetchMock.mock.calls[0] as unknown as [string];
		expect(new URL(url).searchParams.get("param_id")).toBe(id);
	});

	it("GET /elevators/:id returns 404 for an unknown elevator", async () => {
		stubRows([]);

		const res = await app.request("/elevators/unknown");

		expect(res.status).toBe(404);
		expect(await res.json()).toEqual({ error: "elevator_not_found" });
	});
});
