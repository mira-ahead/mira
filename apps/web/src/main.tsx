import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import ReactDOM from "react-dom/client";
import { observeAlerts } from "./features/alerts/monitor";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/inter";

import Loader from "./components/loader";
import { routeTree } from "./routeTree.gen";

observeAlerts();
const queryClient = new QueryClient();

const router = createRouter({
	routeTree,
	defaultPreload: "intent",
	scrollRestoration: true,
	// Screens scroll inside the fixed app shell. Reset new screens while
	// letting the router restore each history entry on Back and Forward.
	scrollToTopSelectors: ["#main > .overflow-y-auto"],
	defaultPendingComponent: () => <Loader />,
	context: { queryClient },
});

declare module "@tanstack/react-router" {
	interface Register {
		router: typeof router;
	}
}

const rootElement = document.getElementById("app");

if (!rootElement) {
	throw new Error("Root element not found");
}

if (!rootElement.innerHTML) {
	// Hand the static title over to the router once the app mounts.
	document.head.querySelector("title")?.remove();
	const root = ReactDOM.createRoot(rootElement);
	root.render(
		<QueryClientProvider client={queryClient}>
			<RouterProvider router={router} />
		</QueryClientProvider>,
	);
}
