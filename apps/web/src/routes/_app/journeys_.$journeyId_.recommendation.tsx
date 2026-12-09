import { createFileRoute } from "@tanstack/react-router";

import { RecommendationScreen } from "@/features/journeys/recommendation-screen";
import { getJourney } from "@/features/journeys/store";

export const Route = createFileRoute(
	"/_app/journeys_/$journeyId_/recommendation",
)({
	validateSearch: (search: {
		alternative?: unknown;
		departAt?: unknown;
	}): { alternative?: string; departAt?: string } =>
		typeof search.alternative === "string" &&
		search.alternative &&
		typeof search.departAt === "string" &&
		!Number.isNaN(Date.parse(search.departAt))
			? { alternative: search.alternative, departAt: search.departAt }
			: {},
	head: () => ({ meta: [{ title: "Recommendation - Mira" }] }),
	component: RecommendationRoute,
});

function RecommendationRoute() {
	const { journeyId } = Route.useParams();
	const { alternative, departAt } = Route.useSearch();
	return (
		<RecommendationScreen
			journey={getJourney(journeyId)}
			reviewed={
				alternative && departAt ? { routeId: alternative, departAt } : undefined
			}
		/>
	);
}
