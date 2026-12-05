import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { PlaceholderScreen } from "@/components/shell/placeholder-screen";

// ponytail: placeholder so the planner has a typed target, the route list comes in its own ticket.
export const Route = createFileRoute("/_app/routes")({
	validateSearch: z.union([
		z.object({ from: z.string(), to: z.string(), departAt: z.string() }),
		z.object({ from: z.string(), to: z.string(), arriveBy: z.string() }),
	]),
	head: () => ({ meta: [{ title: "Routes - Mira" }] }),
	component: RoutesScreen,
});

function RoutesScreen() {
	return (
		<PlaceholderScreen
			title="Routes"
			heading="Step-free routes"
			description="The route list is coming soon."
			backTo="/journeys"
		/>
	);
}
