import { createFileRoute } from "@tanstack/react-router";

import { AskMiraScreen } from "@/features/ask-mira/ask-mira-screen";
import { parseAskSearch } from "@/features/ask-mira/review-question";

export const Route = createFileRoute("/_app/ask")({
	validateSearch: parseAskSearch,
	head: () => ({ meta: [{ title: "Ask Mira - Mira" }] }),
	component: AskRoute,
});

function AskRoute() {
	const { journey, review } = Route.useSearch();
	return <AskMiraScreen journeyId={journey} review={review} />;
}
