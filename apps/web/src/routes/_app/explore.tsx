import { createFileRoute } from "@tanstack/react-router";

import { ExploreScreen } from "@/features/explore/explore-screen";

export const Route = createFileRoute("/_app/explore")({
	head: () => ({ meta: [{ title: "Explore - Mira" }] }),
	component: ExploreScreen,
});
