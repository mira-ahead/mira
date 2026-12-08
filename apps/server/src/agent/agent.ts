import { createMistral } from "@ai-sdk/mistral";
import { propagateAttributes } from "@langfuse/tracing";
import {
	convertToModelMessages,
	isStepCount,
	streamText,
	type UIMessage,
} from "ai";

import { ENV } from "../env.server";
import { SYSTEM_PROMPT } from "./prompt";
import { getElevatorStatus } from "./tools/get-elevator-status";

export const MODEL_ID = "mistral-large-4";

const mistral = createMistral({
	apiKey: ENV.MISTRAL_API_KEY,
});

export const tools = { get_elevator_status: getElevatorStatus };

export const runAgent = async (uiMessages: UIMessage[]) => {
	const messages = await convertToModelMessages(uiMessages);
	return propagateAttributes({ traceName: "mira-agent" }, () =>
		streamText({
			model: mistral(MODEL_ID),
			system: SYSTEM_PROMPT,
			messages,
			tools,
			stopWhen: isStepCount(5),
			telemetry: { functionId: "mira-agent" },
		}),
	);
};
