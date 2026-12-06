import { createFileRoute } from "@tanstack/react-router";

import { JourneyRiskScreen } from "@/features/journey-risk/journey-risk-screen";
import { useJourneys } from "@/features/journeys/store";

export const Route = createFileRoute("/_app/journeys_/$journeyId_/risk")({
	head: () => ({ meta: [{ title: "Journey risk (experimental) - Mira" }] }),
	component: JourneyRiskRoute,
});

function JourneyRiskRoute() {
	const { journeyId } = Route.useParams();
	const journey = useJourneys().find((saved) => saved.id === journeyId);
	return <JourneyRiskScreen journey={journey} />;
}
