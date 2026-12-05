import { createFileRoute } from "@tanstack/react-router";

import { PlanScreen } from "@/features/plan/plan-screen";

export const Route = createFileRoute("/_app/plan")({
	head: () => ({ meta: [{ title: "Plan a journey - Mira" }] }),
	component: PlanScreen,
});
