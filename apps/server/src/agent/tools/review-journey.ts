import { tool } from "ai";
import { z } from "zod";

import type { ResolvedJourney } from "../journey-context";
import { liveDeps } from "../review/live-deps";
import { reviewJourney } from "../review/review";
import type { ReviewDeps, ReviewResult } from "../review/types";

export const reviewFailed = {
	outcome: "uncertain",
	error: "review_unavailable",
} as const;

export const createReviewJourney = (
	journey: ResolvedJourney,
	deps: ReviewDeps = liveDeps,
) =>
	tool({
		description:
			"Review the saved journey the user attached and say whether to keep it or look at an alternative. Use it when the user asks whether to keep, change or switch their journey, or whether it is still a good plan. Takes no input. Returns outcome 'keep', 'review_alternative' or 'uncertain', the evidence on the elevators of the journey, and for 'review_alternative' the alternative to open in the comparison. For a question about one station or one elevator, use get_elevator_status instead.",
		inputSchema: z.object({}),
		execute: async (): Promise<ReviewResult | typeof reviewFailed> => {
			try {
				return await reviewJourney(journey, deps, new Date());
			} catch (error) {
				console.error("Journey review failed", error);
				return reviewFailed;
			}
		},
	});
