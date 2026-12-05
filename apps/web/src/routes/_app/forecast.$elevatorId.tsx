import { createFileRoute } from "@tanstack/react-router";

import { elevatorQueryOptions } from "@/features/elevators/api/get-elevators";
import { forecastQueryOptions } from "@/features/forecast/api/get-forecast";
import { ForecastScreen } from "@/features/forecast/forecast-screen";

function nextHour() {
	const date = new Date();
	date.setMinutes(60, 0, 0);
	return date.toISOString();
}

export const Route = createFileRoute("/_app/forecast/$elevatorId")({
	// An invalid `at` is dropped rather than sent: the server would answer 400.
	validateSearch: (search: { at?: unknown }): { at?: string } => ({
		at:
			typeof search.at === "string" && !Number.isNaN(Date.parse(search.at))
				? search.at
				: undefined,
	}),
	// Without `at`, the forecast is for the next hour.
	loaderDeps: ({ search }) => ({ at: search.at ?? nextHour() }),
	loader: ({ context: { queryClient }, params, deps }) => {
		queryClient.prefetchQuery(elevatorQueryOptions(params.elevatorId));
		queryClient.prefetchQuery(forecastQueryOptions(params.elevatorId, deps.at));
	},
	head: () => ({ meta: [{ title: "Forecast - Mira" }] }),
	component: ForecastRoute,
});

function ForecastRoute() {
	const { elevatorId } = Route.useParams();
	const { at } = Route.useLoaderDeps();
	return <ForecastScreen elevatorId={elevatorId} at={at} />;
}
