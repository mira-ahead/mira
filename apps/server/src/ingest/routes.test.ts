import { afterEach, describe, expect, it, vi } from "vitest";

import { app } from "../index";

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
