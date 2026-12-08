import { describe, expect, it, vi } from "vitest";

const { streamText } = vi.hoisted(() => ({ streamText: vi.fn(() => ({})) }));
vi.mock("ai", async (importOriginal) => ({
	...(await importOriginal<typeof import("ai")>()),
	streamText,
}));

import { runAgent } from "./agent";
import type { ResolvedJourney } from "./journey-context";

const journey: ResolvedJourney = {
	context: {
		origin: "Secret Origin",
		destination: "Secret Destination",
		departAt: "2026-12-05T13:00:00Z",
		arriveAt: "2026-12-05T13:40:00Z",
		preferences: { stepFree: true },
		route: {
			label: "Secret Route",
			decision: "kept",
			elevators: { verification: "verified", ids: [] },
		},
	},
	elevators: [],
};

describe("runAgent", () => {
	it("puts the journey in the system prompt", async () => {
		await runAgent([], journey);

		const [{ system }] = streamText.mock.calls[0] as unknown as [
			{ system: string },
		];
		expect(system).toContain("Secret Route");
	});

	it("keeps the base prompt without a journey", async () => {
		streamText.mockClear();
		await runAgent([]);

		const [{ system }] = streamText.mock.calls[0] as unknown as [
			{ system: string },
		];
		expect(system).not.toContain("Secret Route");
	});

	it.each([
		["with a journey", journey],
		["without a journey", undefined],
	])("never records conversation content %s", async (_, j) => {
		streamText.mockClear();
		await runAgent([], j);

		const [{ telemetry }] = streamText.mock.calls[0] as unknown as [
			{ telemetry: Record<string, unknown> },
		];
		expect(telemetry).toMatchObject({
			functionId: "mira-agent",
			recordInputs: false,
			recordOutputs: false,
		});
	});
});
