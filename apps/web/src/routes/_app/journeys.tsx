import { createFileRoute } from "@tanstack/react-router";

import { JourneysScreen } from "@/features/journeys/journeys-screen";

export const Route = createFileRoute("/_app/journeys")({
	head: () => ({ meta: [{ title: "Journeys - Mira" }] }),
	component: JourneysScreen,
});
