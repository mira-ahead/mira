import { describe, expect, it, vi } from "vitest";

const { generateText } = vi.hoisted(() => ({
	generateText: vi.fn(async () => ({
		output: {
			searches: [{ anchor: "arrive_by", shiftMinutes: 0 }],
			chosenId: null,
			reason: "evidence_insufficient",
		},
	})),
}));
vi.mock("ai", async (importOriginal) => ({
	...(await importOriginal<typeof import("ai")>()),
	generateText,
}));

import { buildSystemPrompt, SYSTEM_PROMPT } from "../prompt";
import { critic, routeAgent } from "./agents";
import { DEMO_JOURNEY } from "./fixtures/demo-scenario";

describe("Route Agent and Critic", () => {
	it.each([
		[
			"route-agent",
			() =>
				routeAgent({
					planState: "risky",
					riskyCount: 1,
					minutesUntilDeparture: 30,
					journeyMinutes: 20,
				}),
		],
		[
			"critic",
			() =>
				critic({
					plan: {
						state: "risky",
						riskyElevators: 1,
						weakElevators: 0,
						reasons: [],
					},
					options: [],
				}),
		],
	])("%s records no input or output in Langfuse", async (functionId, run) => {
		generateText.mockClear();

		await run();

		const [{ telemetry }] = generateText.mock.calls[0] as unknown as [
			{ telemetry: Record<string, unknown> },
		];
		expect(telemetry).toEqual({
			functionId,
			recordInputs: false,
			recordOutputs: false,
		});
	});

	it("never sends a place name or a route label to the Route Agent", async () => {
		generateText.mockClear();

		await routeAgent({
			planState: "risky",
			riskyCount: 1,
			minutesUntilDeparture: 30,
			journeyMinutes: 20,
		});

		const [{ prompt }] = generateText.mock.calls[0] as unknown as [
			{ prompt: string },
		];
		expect(Object.keys(JSON.parse(prompt)).sort()).toEqual([
			"journeyMinutes",
			"minutesUntilDeparture",
			"planState",
			"riskyCount",
		]);
	});
});

describe("system prompt", () => {
	const withJourney = buildSystemPrompt(DEMO_JOURNEY);

	it("tells the Planner when to review, and not to suggest more than the review returns", () => {
		expect(withJourney).toContain("review_journey");
		expect(withJourney).toContain("confirm the change there");
		expect(withJourney).toContain("get_elevator_status, even when a journey");
	});

	it("does not mention review_journey without an attached journey", () => {
		expect(SYSTEM_PROMPT).not.toContain("review_journey");
	});
});
