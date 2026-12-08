import { describe, expect, it, vi } from "vitest";

const { flushTraces, runAgent } = vi.hoisted(() => ({
	flushTraces: vi.fn(async () => undefined),
	runAgent: vi.fn(),
}));
vi.mock("../lib/langfuse", () => ({ flushTraces }));
vi.mock("./agent", () => ({ runAgent }));

import { app } from "../index";

describe("POST /ai", () => {
	it("streams the agent result as a UI message stream and flushes traces after it", async () => {
		runAgent.mockResolvedValue({
			finishReason: Promise.resolve("stop"),
			stream: new ReadableStream({
				start(controller) {
					controller.enqueue({ type: "start" });
					controller.enqueue({ type: "finish" });
					controller.close();
				},
			}),
		});
		const waitUntil = vi.fn();

		const res = await app.request(
			"/ai",
			{
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ messages: [] }),
			},
			{},
			{ waitUntil, passThroughOnException: () => undefined, props: {} },
		);
		await res.text();

		expect(res.status).toBe(200);
		expect(res.headers.get("content-type")).toContain("text/event-stream");
		expect(runAgent).toHaveBeenCalledWith([], undefined);
		expect(waitUntil).toHaveBeenCalledOnce();
		await waitUntil.mock.calls[0]?.[0];
		expect(flushTraces).toHaveBeenCalled();
	});

	it("rejects a malformed journey context without calling the model", async () => {
		runAgent.mockClear();

		const res = await app.request(
			"/ai",
			{
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ messages: [], journeyContext: { origin: "" } }),
			},
			{},
			{
				waitUntil: vi.fn(),
				passThroughOnException: () => undefined,
				props: {},
			},
		);

		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ error: "invalid_journey_context" });
		expect(runAgent).not.toHaveBeenCalled();
	});
});

describe("POST /ai journey context", () => {
	const post = (body: unknown) =>
		app.request(
			"/ai",
			{
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify(body),
			},
			{},
			{
				waitUntil: vi.fn(),
				passThroughOnException: () => undefined,
				props: {},
			},
		);

	const unverified = {
		origin: "A",
		destination: "B",
		departAt: "2026-12-05T13:00:00Z",
		arriveAt: "2026-12-05T13:40:00Z",
		preferences: { stepFree: true },
		route: {
			label: "Line 4",
			decision: "planned",
			elevators: { verification: "unverified" },
		},
	};

	it("passes a valid context to the agent", async () => {
		runAgent.mockClear();
		runAgent.mockResolvedValue({
			finishReason: Promise.resolve("stop"),
			stream: new ReadableStream({ start: (c) => c.close() }),
		});

		const res = await post({ messages: [], journeyContext: unverified });
		await res.text();

		expect(res.status).toBe(200);
		expect(runAgent).toHaveBeenCalledWith(
			[],
			expect.objectContaining({ context: unverified }),
		);
	});

	it("rejects an unknown elevator id without calling the model", async () => {
		runAgent.mockClear();
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => new Response("")),
		);

		const res = await post({
			messages: [],
			journeyContext: {
				...unverified,
				route: {
					label: "L",
					decision: "kept",
					elevators: { verification: "verified", ids: ["nope"] },
				},
			},
		});
		vi.unstubAllGlobals();

		expect(res.status).toBe(400);
		expect(runAgent).not.toHaveBeenCalled();
	});

	it("returns 502 when the status data is unavailable", async () => {
		runAgent.mockClear();
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => Promise.reject(new Error("down"))),
		);

		const res = await post({
			messages: [],
			journeyContext: {
				...unverified,
				route: {
					label: "L",
					decision: "kept",
					elevators: { verification: "verified", ids: ["a"] },
				},
			},
		});
		vi.unstubAllGlobals();

		expect(res.status).toBe(502);
		expect(runAgent).not.toHaveBeenCalled();
	});

	it("returns 400 for a body that is not an object", async () => {
		expect((await post(null)).status).toBe(400);
	});
});
