import { createFileRoute } from "@tanstack/react-router";

import { JourneyScreen } from "@/features/journeys/journey-screen";

// `journeys_` keeps it out of the Journeys home layout: /journeys/$journeyId is its own screen.
export const Route = createFileRoute("/_app/journeys_/$journeyId")({
	head: () => ({ meta: [{ title: "Journey - Mira" }] }),
	component: JourneyRoute,
});

function JourneyRoute() {
	const { journeyId } = Route.useParams();
	return <JourneyScreen journeyId={journeyId} />;
}
