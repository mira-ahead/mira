import { tool } from "ai";
import { z } from "zod";
import { observeHandoff } from "../../lib/langfuse";
import type { ResolvedJourney } from "../journey-context";
import { liveDeps } from "../review/live-deps";
import { reviewJourney } from "../review/review";
import type { ReviewDeps, ReviewResult } from "../review/types";

const REVIEW_BUDGET_MS = 30_000;

export const reviewFailed = {
	outcome: "uncertain",
	error: "review_unavailable",
} as const;

export const reviewMetadata = (
	result: ReviewResult | typeof reviewFailed,
): Record<string, string> =>
	"error" in result
		? { outcome: result.outcome, reasons: result.error }
		: { outcome: result.outcome, reasons: result.uncertainty.join(",") };

export const createReviewJourney = (
	journey: ResolvedJourney,
	deps: ReviewDeps = liveDeps,
) =>
	tool({
		description:
			"Review the saved journey the user attached and say whether to keep it or look at an alternative. Use it when the user asks whether to keep, change or switch their journey, or whether it is still a good plan. Takes no input. Returns outcome 'keep', 'review_alternative' or 'uncertain', the evidence on the elevators of the journey, and for 'review_alternative' the alternative to open in the comparison. For a question about one station or one elevator, use get_elevator_status instead.",
		inputSchema: z.object({}),
		execute: async (): Promise<ReviewResult | typeof reviewFailed> => {
			let timer: ReturnType<typeof setTimeout> | undefined;
			try {
				return await Promise.race([
					observeHandoff(
						"review-journey",
						{ handoff: "planner-to-review" },
						() => reviewJourney(journey, deps, new Date()),
						reviewMetadata,
					),
					new Promise<never>((_, reject) => {
						timer = setTimeout(
							() => reject(new Error("Journey review timed out")),
							REVIEW_BUDGET_MS,
						);
					}),
				]);
			} catch (error) {
				console.error("Journey review failed", error);
				return reviewFailed;
			} finally {
				clearTimeout(timer);
			}
		},
	});
