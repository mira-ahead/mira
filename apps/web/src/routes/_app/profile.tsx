import { createFileRoute } from "@tanstack/react-router";

import { PlaceholderScreen } from "@/components/shell/placeholder-screen";

export const Route = createFileRoute("/_app/profile")({
	head: () => ({ meta: [{ title: "Profile - Mira" }] }),
	component: ProfileScreen,
});

function ProfileScreen() {
	return (
		<PlaceholderScreen
			title="Profile"
			backTo="/journeys"
			heading="Your profile"
			description="Your settings are coming soon."
		/>
	);
}
