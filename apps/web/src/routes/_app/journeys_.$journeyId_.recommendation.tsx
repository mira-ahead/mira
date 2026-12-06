import { createFileRoute } from "@tanstack/react-router";

import { RecommendationScreen } from "@/features/journeys/recommendation-screen";
import { getJourney } from "@/features/journeys/store";

export const Route = createFileRoute(
	"/_app/journeys_/$journeyId_/recommendation",
)({
	head: () => ({ meta: [{ title: "Recommendation - Mira" }] }),
	component: RecommendationRoute,
});

function RecommendationRoute() {
	const { journeyId } = Route.useParams();
	return <RecommendationScreen journey={getJourney(journeyId)} />;
}
