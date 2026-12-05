import { queryOptions } from "@tanstack/react-query";
import type { InferResponseType } from "hono/client";

import { api } from "@/lib/api-client";

const forecastEndpoint = api.elevators[":id"].forecast;

export type Forecast = InferResponseType<
	(typeof forecastEndpoint)["$get"],
	200
>;
type ForecastAnswer = InferResponseType<
	(typeof forecastEndpoint)["$get"],
	200 | 400 | 404
>;

export const forecastQueryOptions = (id: string, at: string) =>
	queryOptions({
		queryKey: ["elevators", id, "forecast", at],
		queryFn: async ({ signal }) => {
			// The route reads `at` without a validator, so the RPC client doesn't type it.
			const url = forecastEndpoint.$url({
				param: { id: encodeURIComponent(id) },
			});
			url.searchParams.set("at", at);
			const response = await fetch(url, { signal });
			// 400 at_out_of_range and 404 forecast_not_found are answers, not failures.
			if (response.ok || response.status === 400 || response.status === 404) {
				return (await response.json()) as ForecastAnswer;
			}
			throw new Error("Forecast request failed");
		},
	});
