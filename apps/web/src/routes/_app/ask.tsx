import { createFileRoute } from "@tanstack/react-router";

import { AskMiraScreen } from "@/features/ask-mira/ask-mira-screen";

export const Route = createFileRoute("/_app/ask")({
	validateSearch: (search: {
		journey?: unknown;
		review?: unknown;
	}): { journey?: string; review?: true } => {
		const journey =
			typeof search.journey === "string" && search.journey
				? search.journey
				: undefined;
		return {
			journey,
			review:
				journey && (search.review === true || search.review === "true")
					? true
					: undefined,
		};
	},
	head: () => ({ meta: [{ title: "Ask Mira - Mira" }] }),
	component: AskRoute,
});

function AskRoute() {
	const { journey, review } = Route.useSearch();
	return <AskMiraScreen journeyId={journey} review={review} />;
}
