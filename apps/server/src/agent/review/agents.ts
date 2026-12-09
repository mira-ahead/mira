import { createMistral } from "@ai-sdk/mistral";
import { generateText, Output } from "ai";

import { ENV } from "../../env.server";
import { observeHandoff } from "../../lib/langfuse";
import {
	type CriticInput,
	MAX_SHIFT_MINUTES,
	type RouteAgentInput,
	type Strategy,
	strategySchema,
	type Verdict,
	verdictSchema,
} from "./types";

const MODEL_ID = "mistral-large-4";

const mistral = createMistral({ apiKey: ENV.MISTRAL_API_KEY });

const TIMEOUT_MS = 20_000;

const telemetry = (functionId: string) => ({
	functionId,
	recordInputs: false,
	recordOutputs: false,
});

// An open-ended prompt made the model reason for ~20 s: keep the rules explicit.
const ROUTE_AGENT_PROMPT = `You choose search strategies for alternative step-free routes. You never recommend a route. Answer with the JSON only, no explanation.

Rules, applied in order:
1. Always include {anchor: "arrive_by", shiftMinutes: 0}: the same arrival time.
2. If minutesUntilDeparture is at least 15, add {anchor: "arrive_by", shiftMinutes: 15}: leave earlier.
3. Never add anything else. Never use a shiftMinutes above ${MAX_SHIFT_MINUTES}.`;

// Same reason as the Route Agent prompt.
const CRITIC_PROMPT = `You pick one alternative route for a traveller who needs step-free access, or none. The server already checked that every option is verified, step-free and arrives in time. Answer with the JSON only, no explanation.

Rules, applied in order:
1. Keep only options that are a real gain: riskyElevators lower than the plan's riskyElevators, or, when the plan state is "uncertain", riskyElevators equal to 0 (every option already has complete evidence, so it removes the uncertainty).
2. If none is left, or the best one leaves more than 45 minutes earlier or later, return chosenId null with reason "trade_off_too_large" or "evidence_insufficient".
3. Otherwise pick the one with the lowest riskyElevators, then the highest avoidsAtRiskElevators, then the smallest absolute departShiftMinutes, and return its id with reason "clear_gain".
Copy the id exactly from the options. Never invent one.`;

export const routeAgent = (input: RouteAgentInput): Promise<Strategy> =>
	observeHandoff(
		"route-agent",
		{ handoff: "planner-to-route-agent" },
		async () => {
			const { output } = await generateText({
				model: mistral(MODEL_ID),
				system: ROUTE_AGENT_PROMPT,
				prompt: JSON.stringify(input),
				output: Output.object({ schema: strategySchema }),
				providerOptions: { mistral: { reasoningEffort: "low" } },
				abortSignal: AbortSignal.timeout(TIMEOUT_MS),
				telemetry: telemetry("route-agent"),
			});
			return output;
		},
		(strategy) => ({ searches: String(strategy.searches.length) }),
	);

export const critic = (input: CriticInput): Promise<Verdict> =>
	observeHandoff(
		"critic",
		{ handoff: "route-agent-to-critic" },
		async () => {
			const { output } = await generateText({
				model: mistral(MODEL_ID),
				system: CRITIC_PROMPT,
				prompt: JSON.stringify(input),
				output: Output.object({ schema: verdictSchema }),
				providerOptions: { mistral: { reasoningEffort: "low" } },
				abortSignal: AbortSignal.timeout(TIMEOUT_MS),
				telemetry: telemetry("critic"),
			});
			return output;
		},
		(verdict) => ({
			verdict: verdict.reason,
			chose: verdict.chosenId === null ? "none" : "one",
		}),
	);
