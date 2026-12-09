import { createMistral } from "@ai-sdk/mistral";
import { propagateAttributes } from "@langfuse/tracing";
import {
	convertToModelMessages,
	isStepCount,
	streamText,
	type UIMessage,
} from "ai";

import { ENV } from "../env.server";
import { journeyTraceMetadata, type ResolvedJourney } from "./journey-context";
import { buildSystemPrompt } from "./prompt";
import { getElevatorStatus } from "./tools/get-elevator-status";
import { createReviewJourney } from "./tools/review-journey";

export const MODEL_ID = "mistral-large-4";

const mistral = createMistral({
	apiKey: ENV.MISTRAL_API_KEY,
});

export const toolsFor = (journey?: ResolvedJourney) => ({
	get_elevator_status: getElevatorStatus,
	...(journey ? { review_journey: createReviewJourney(journey) } : {}),
});

export const runAgent = async (
	uiMessages: UIMessage[],
	journey?: ResolvedJourney,
) => {
	const messages = await convertToModelMessages(uiMessages);
	return propagateAttributes(
		{ traceName: "mira-agent", metadata: journeyTraceMetadata(journey) },
		() =>
			streamText({
				model: mistral(MODEL_ID),
				system: buildSystemPrompt(journey),
				messages,
				tools: toolsFor(journey),
				providerOptions: {
					mistral: { reasoningEffort: "low" },
				},
				stopWhen: isStepCount(5),
				telemetry: {
					functionId: "mira-agent",
					recordInputs: false,
					recordOutputs: false,
				},
			}),
	);
};
