import { createFileRoute } from "@tanstack/react-router";

import { ForecastScreen } from "@/features/forecast/forecast-screen";

export const Route = createFileRoute("/_app/forecast/$elevatorId")({
	// ponytail: `at` is only carried for now, the expected availability ticket reads it.
	validateSearch: (search: { at?: unknown }): { at?: string } => ({
		at: typeof search.at === "string" ? search.at : undefined,
	}),
	head: () => ({ meta: [{ title: "Forecast - Mira" }] }),
	component: ForecastRoute,
});

function ForecastRoute() {
	const { elevatorId } = Route.useParams();
	return <ForecastScreen elevatorId={elevatorId} />;
}
