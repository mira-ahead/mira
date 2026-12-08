import { afterEach, describe, expect, it, vi } from "vitest";

import { app } from "../index";
import type { Place } from "./prim";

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
		vi.doMock("../env.server", async (importOriginal) => {
			const { ENV } = await importOriginal<typeof import("../env.server")>();
			return {
				ENV: new Proxy(ENV, {
					get: (target, key) =>
						key === "PRIM_API_KEY" ? undefined : Reflect.get(target, key),
				}),
			};
		});
		const { app: appWithoutKey } = await import("../index");
		vi.doUnmock("../env.server");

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
