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
		expect(runAgent).toHaveBeenCalledWith([]);
		expect(waitUntil).toHaveBeenCalledOnce();
		await waitUntil.mock.calls[0]?.[0];
		expect(flushTraces).toHaveBeenCalled();
	});
});
