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

export const MODEL_ID = "mistral-large-4";

const mistral = createMistral({
	apiKey: ENV.MISTRAL_API_KEY,
});

export const tools = { get_elevator_status: getElevatorStatus };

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
				tools,
				providerOptions: {
					mistral: { reasoningEffort: "low" },
				},
				stopWhen: isStepCount(5),
				// Chat history can carry journey details after the chip is removed,
				// so conversation content is never recorded.
				telemetry: {
					functionId: "mira-agent",
					recordInputs: false,
					recordOutputs: false,
				},
			}),
	);
};
