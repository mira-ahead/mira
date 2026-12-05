import { createFileRoute } from "@tanstack/react-router";

import { PlaceholderScreen } from "@/components/shell/placeholder-screen";

export const Route = createFileRoute("/_app/plan")({
	head: () => ({ meta: [{ title: "Plan a journey - Mira" }] }),
	component: PlanScreen,
});

function PlanScreen() {
	return (
		<PlaceholderScreen
			title="Plan a journey"
			heading="Where are you going?"
			description="Planning a journey is coming soon."
		/>
	);
}
