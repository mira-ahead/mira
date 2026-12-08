import type { QueryClient } from "@tanstack/react-query";
import { clearDismissedAlerts } from "../journeys/dismissed-alerts";
import { clearJourneys } from "../journeys/store";
import { clearSwitchedRoutes } from "../journeys/switched-routes";

export function clearSavedJourneys(queryClient: QueryClient) {
	clearJourneys();
	clearDismissedAlerts();
	clearSwitchedRoutes();
	queryClient.removeQueries({ queryKey: ["journey-watch"] });
}
