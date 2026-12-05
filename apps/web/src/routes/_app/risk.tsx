import { createFileRoute } from "@tanstack/react-router";

import { JourneyRiskScreen } from "@/features/journey-risk/journey-risk-screen";

export const Route = createFileRoute("/_app/risk")({
	head: () => ({ meta: [{ title: "Journey risk - Mira" }] }),
	component: JourneyRiskScreen,
});
