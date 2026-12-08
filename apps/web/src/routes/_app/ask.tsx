import { createFileRoute } from "@tanstack/react-router";

import { AskMiraScreen } from "@/features/ask-mira/ask-mira-screen";

export const Route = createFileRoute("/_app/ask")({
	validateSearch: (search: { journey?: unknown }): { journey?: string } => ({
		journey:
			typeof search.journey === "string" && search.journey
				? search.journey
				: undefined,
	}),
	head: () => ({ meta: [{ title: "Ask Mira - Mira" }] }),
	component: AskRoute,
});

function AskRoute() {
	const { journey } = Route.useSearch();
	return <AskMiraScreen journeyId={journey} />;
}
