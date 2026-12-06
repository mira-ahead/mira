import type { QueryClient } from "@tanstack/react-query";
import { clearDismissedAlerts } from "../journeys/dismissed-alerts";
import { clearJourneys } from "../journeys/store";

export function clearSavedJourneys(queryClient: QueryClient) {
	clearJourneys();
	clearDismissedAlerts();
	queryClient.removeQueries({ queryKey: ["journey-watch"] });
}
