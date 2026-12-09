import type { JourneyAttachment } from "./journey-context";

/** The question "Check this journey" puts in the composer, ready to send. */
export const REVIEW_QUESTION =
	"Should I keep this journey, or is there a better route?";

export type AskSearch = { journey?: string; review?: true };

/** Reads the Ask Mira URL: a review only makes sense for a journey. */
export function parseAskSearch(search: {
	journey?: unknown;
	review?: unknown;
}): AskSearch {
	const journey =
		typeof search.journey === "string" && search.journey
			? search.journey
			: undefined;
	const review = search.review === true || search.review === "true";
	return { journey, review: journey && review ? true : undefined };
}

/** The question to start with: only for a journey Mira can actually see. */
export const reviewPrefill = (
	review: boolean | undefined,
	attachment: Pick<JourneyAttachment, "status"> | null,
) => (review && attachment?.status === "attached" ? REVIEW_QUESTION : "");
