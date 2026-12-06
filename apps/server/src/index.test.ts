import { afterEach, describe, expect, it, vi } from "vitest";

import { app } from "./index";
import type { Place } from "./prim";

// Fixed line data, so the tests do not change when the script regenerates the file.
vi.mock("./station-lines.json", () => ({
	default: {
		lines: {
			"IDFM:C01372": {
				mode: "metro",
				code: "2",
				color: "#0055c8",
				textColor: "#ffffff",
			},
			"IDFM:C01374": {
				mode: "metro",
				code: "4",
				color: "#a0006e",
				textColor: "#ffffff",
			},
		},
		stations: { "71426": ["IDFM:C01372", "IDFM:C01374"] },
	},
}));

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
			lines: [
				{
					id: "IDFM:C01372",
					mode: "metro",
					code: "2",
					color: "#0055c8",
					textColor: "#ffffff",
				},
				{
					id: "IDFM:C01374",
					mode: "metro",
					code: "4",
					color: "#a0006e",
					textColor: "#ffffff",
				},
			],
			state: "working",
			reason: null,
			stateSince: "2026-12-05T07:00:00.000Z",
			reportedAt: "2026-12-05T11:00:00.000Z",
		});
	});

	it("GET /elevators gives no lines to a station missing from the IDFM line data", async () => {
		// "constructor" also checks that Object.prototype keys are not read as stations.
		stubRows([row({ station_id: "constructor" })]);

		const res = await app.request("/elevators");
		const { elevators } = (await res.json()) as {
			elevators: { lines: unknown[] }[];
		};

		expect(elevators[0]?.lines).toEqual([]);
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

describe("GET /places", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	// Shape of a Navitia /places response, as served by PRIM.
	const primPlace = (embeddedType: string, i: number) => ({
		id: `${embeddedType}:${i}`,
		name: `${embeddedType} ${i}`,
		quality: 90,
		embedded_type: embeddedType,
		[embeddedType]: {
			id: `${embeddedType}:${i}`,
			coord: { lon: "2.347", lat: "48.858" },
		},
	});

	const stubPrim = (places: unknown[]) => {
		const fetchMock = vi.fn(async (_url: URL, _init: RequestInit) =>
			Response.json({ places }),
		);
		vi.stubGlobal("fetch", fetchMock);
		return fetchMock;
	};

	it("returns 400 when q is shorter than 2 characters", async () => {
		const fetchMock = stubPrim([]);

		const res = await app.request("/places?q=c");

		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ error: "query_too_short" });
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("returns 503 without calling PRIM when the key is missing", async () => {
		const fetchMock = stubPrim([]);
		vi.resetModules();
		vi.doMock("./env.server", async (importOriginal) => {
			const { ENV } = await importOriginal<typeof import("./env.server")>();
			return {
				ENV: new Proxy(ENV, {
					get: (target, key) =>
						key === "PRIM_API_KEY" ? undefined : Reflect.get(target, key),
				}),
			};
		});
		const { app: appWithoutKey } = await import("./index");
		vi.doUnmock("./env.server");

		const res = await appWithoutKey.request("/places?q=chatelet");

		expect(res.status).toBe(503);
		expect(await res.json()).toEqual({ error: "places_unavailable" });
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("maps PRIM types to station, address and place", async () => {
		stubPrim(
			[
				"stop_area",
				"stop_point",
				"address",
				"poi",
				"administrative_region",
			].map(primPlace),
		);

		const res = await app.request("/places?q=chatelet");

		expect(res.status).toBe(200);
		const { places } = (await res.json()) as { places: Place[] };
		expect(places.map((place) => place.type)).toEqual([
			"station",
			"station",
			"address",
			"place",
			"place",
		]);
		expect(places[0]).toEqual({
			id: "stop_area:0",
			name: "stop_area 0",
			type: "station",
			location: { lat: 48.858, lon: 2.347 },
		});
	});

	it("returns 10 places at most", async () => {
		const fetchMock = stubPrim(
			Array.from({ length: 15 }, (_, i) => primPlace("stop_area", i)),
		);

		const res = await app.request("/places?q=gare");

		const { places } = (await res.json()) as { places: Place[] };
		expect(places).toHaveLength(10);
		const url = fetchMock.mock.calls[0]?.[0];
		expect(url?.searchParams.get("q")).toBe("gare");
		expect(url?.searchParams.get("count")).toBe("10");
	});

	it("sends the PRIM key to PRIM only, never to the client", async () => {
		const fetchMock = stubPrim([primPlace("stop_area", 0)]);

		const res = await app.request("/places?q=chatelet");

		expect(fetchMock.mock.calls[0]?.[1].headers).toEqual({
			apiKey: "test-not-a-real-prim-key",
		});
		expect(await res.text()).not.toContain("test-not-a-real-prim-key");
		expect(JSON.stringify([...res.headers])).not.toContain(
			"test-not-a-real-prim-key",
		);
	});
});

describe("GET /routes", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	const m14Journey = {
		departure_date_time: "20261206T080114",
		arrival_date_time: "20261206T080401",
		duration: 167,
		sections: [
			{
				type: "public_transport",
				duration: 167,
				departure_date_time: "20261206T080114",
				arrival_date_time: "20261206T080401",
				from: {
					name: "Châtelet (Paris)",
					stop_point: { stop_area: { id: "stop_area:IDFM:71264" } },
				},
				to: {
					name: "Gare de Lyon (Paris)",
					stop_point: { stop_area: { id: "stop_area:IDFM:73626" } },
				},
				display_informations: { code: "14" },
			},
		],
	};

	const stubPrimAndClickHouse = (prim: unknown, primStatus = 200) => {
		const fetchMock = vi.fn(async (input: URL | string) => {
			const url = new URL(input.toString());
			if (url.hostname.startsWith("prim.")) {
				return Response.json(prim, { status: primStatus });
			}
			return new Response(
				[
					{ station_id: "71264", id: "chatelet-1", description: "Ligne M14" },
					{
						station_id: "73626",
						id: "gdl-1",
						description: "Quais de la ligne 14",
					},
					{
						station_id: "73626",
						id: "gdl-2",
						description: "Ligne RER A - Ligne M14",
					},
					{
						station_id: "73626",
						id: "gdl-hall",
						description: "Hall 3 / depose minute",
					},
				]
					.map((row) => `${JSON.stringify(row)}\n`)
					.join(""),
			);
		});
		vi.stubGlobal("fetch", fetchMock);
		return fetchMock;
	};

	it.each([
		["/routes?to=b&departAt=2026-12-06T08:00:00Z", "invalid_place"],
		["/routes?from=a&to=b", "invalid_time"],
		[
			"/routes?from=a&to=b&departAt=2026-12-06T08:00:00Z&arriveBy=2026-12-06T09:00:00Z",
			"invalid_time",
		],
		["/routes?from=a&to=b&departAt=tomorrow", "invalid_time"],
	])("returns 400 for %s", async (path, error) => {
		const fetchMock = stubPrimAndClickHouse({ journeys: [] });

		const res = await app.request(path);

		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ error });
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("asks PRIM for wheelchair routes at the Paris local time", async () => {
		const fetchMock = stubPrimAndClickHouse({ journeys: [m14Journey] });

		const res = await app.request(
			"/routes?from=stop_area:IDFM:71264&to=stop_area:IDFM:73626&arriveBy=2026-12-06T08:00:00Z",
		);

		expect(res.status).toBe(200);
		const primUrl = new URL(String(fetchMock.mock.calls[0]?.[0]));
		expect(primUrl.searchParams.get("wheelchair")).toBe("true");
		expect(primUrl.searchParams.get("datetime")).toBe("20261206T090000");
		expect(primUrl.searchParams.get("datetime_represents")).toBe("arrival");
	});

	it("returns the demo route's exact elevators for Châtelet to Gare de Lyon on Metro 14", async () => {
		stubPrimAndClickHouse({ journeys: [m14Journey] });

		const res = await app.request(
			"/routes?from=stop_area:IDFM:71264&to=stop_area:IDFM:73626&departAt=2026-12-06T08:00:00%2B01:00",
		);
		const { routes } = (await res.json()) as {
			routes: { elevators: string[]; steps: { type: string }[] }[];
		};

		expect(routes[0]?.elevators).toEqual([
			"RATP:LiftEquipment:118051-SY-ASC-ASC_1:LOC",
			"RATP:LiftEquipment:118053-SY-ASC-ASC_8:LOC",
			"RATP:LiftEquipment:136021-SY-ASC-PBS_1:LOC",
			"RATP:LiftEquipment:136021-SY-ASC-PBS_2:LOC",
		]);
		expect(routes[0]?.steps.map((step) => step.type)).toEqual([
			"elevator",
			"ride",
			"elevator",
			"elevator",
		]);
	});

	it("returns the elevators of the stations for a route that isn't a demo", async () => {
		stubPrimAndClickHouse({
			journeys: [
				{
					...m14Journey,
					sections: m14Journey.sections.map((section) => ({
						...section,
						display_informations: { code: "1" },
					})),
				},
			],
		});

		const res = await app.request(
			"/routes?from=stop_area:IDFM:71264&to=stop_area:IDFM:73626&departAt=2026-12-06T08:00:00%2B01:00",
		);
		const { routes } = (await res.json()) as {
			routes: { id: string; elevators: string[]; departAt: string }[];
		};

		expect(routes).toHaveLength(1);
		expect(routes[0]).toMatchObject({
			id: "1-20261206T080114",
			departAt: "2026-12-06T07:01:14.000Z",
			elevators: ["chatelet-1", "gdl-1", "gdl-2", "gdl-hall"],
		});
	});

	it("returns no route when PRIM finds no solution", async () => {
		stubPrimAndClickHouse({ error: { id: "no_solution" } }, 404);

		const res = await app.request(
			"/routes?from=a&to=b&departAt=2026-12-06T08:00:00Z",
		);

		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ routes: [] });
	});
});

describe("GET /health/ingest", () => {
	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	const stubLastFetch = (lastFetchedAt: number | null) => {
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		vi.stubGlobal(
			"fetch",
			vi.fn(
				async () =>
					new Response(
						lastFetchedAt === null
							? ""
							: `{"last_fetched_at":${lastFetchedAt}}\n`,
					),
			),
		);
	};

	const at = (iso: string) => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(new Date(iso));
	};

	it("returns 200 with the last fetch time when the data is recent", async () => {
		at("2026-12-06T10:00:00Z");
		stubLastFetch(Date.parse("2026-12-06T08:35:00Z") / 1000);

		const res = await app.request("/health/ingest");

		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({
			status: "ok",
			lastFetchedAt: "2026-12-06T08:35:00.000Z",
		});
	});

	it("returns 503 stale when the last fetch is older than 18 hours", async () => {
		at("2026-12-07T10:00:00Z");
		stubLastFetch(Date.parse("2026-12-06T08:35:00Z") / 1000);

		const res = await app.request("/health/ingest");

		expect(res.status).toBe(503);
		expect(await res.json()).toEqual({
			status: "stale",
			lastFetchedAt: "2026-12-06T08:35:00.000Z",
		});
	});

	it("returns 503 stale with no date when there is no data", async () => {
		stubLastFetch(0);

		const res = await app.request("/health/ingest");

		expect(res.status).toBe(503);
		expect(await res.json()).toEqual({ status: "stale", lastFetchedAt: null });
	});

	it("returns 503 error when ClickHouse is unreachable", async () => {
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => {
				throw new TypeError("fetch failed");
			}),
		);

		const res = await app.request("/health/ingest");

		expect(res.status).toBe(503);
		expect(await res.json()).toEqual({ status: "error", lastFetchedAt: null });
	});
});
