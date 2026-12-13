import type { JourneyAttachment } from "./journey-context";

export const REVIEW_QUESTION =
	"Should I keep this journey, or is there a better route?";

export type AskSearch = { journey?: string; review?: true; elevator?: string };

export function parseAskSearch(search: {
	journey?: unknown;
	review?: unknown;
	elevator?: unknown;
}): AskSearch {
	const journey =
		typeof search.journey === "string" && search.journey
			? search.journey
			: undefined;
	const review = search.review === true || search.review === "true";
	if (!journey && typeof search.elevator === "string" && search.elevator)
		return { elevator: search.elevator };
	return { journey, review: journey && review ? true : undefined };
}

export const reviewPrefill = (
	review: boolean | undefined,
	attachment: Pick<JourneyAttachment, "status"> | null,
) => (review && attachment?.status === "attached" ? REVIEW_QUESTION : "");
