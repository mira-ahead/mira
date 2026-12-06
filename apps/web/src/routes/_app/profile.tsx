import { createFileRoute } from "@tanstack/react-router";

import { ProfileScreen } from "@/features/profile/profile-screen";

export const Route = createFileRoute("/_app/profile")({
	head: () => ({ meta: [{ title: "Profile - Mira" }] }),
	component: ProfileScreen,
});
