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

// In UTC, so a device in a half-hour time zone still asks for a whole hour.
const nextHour = () =>
	new Date(Math.ceil(Date.now() / 3_600_000) * 3_600_000).toISOString();

// Without `at`, the forecast is for the next hour, computed on each fetch so a
// refetch an hour later never asks for an hour that has passed.
export const forecastQueryOptions = (id: string, at?: string) =>
	queryOptions({
		queryKey: ["elevators", id, "forecast", at ?? "next"],
		// The loader prefetches it: fetch once per visit, not again on mount.
		staleTime: 5 * 60 * 1000,
		queryFn: async ({ signal }) => {
			// The route reads `at` without a validator, so the RPC client doesn't type it.
			const url = forecastEndpoint.$url({
				param: { id: encodeURIComponent(id) },
			});
			url.searchParams.set("at", at ?? nextHour());
			const response = await fetch(url, { signal });
			// 400 at_out_of_range and 404 forecast_not_found are answers, not failures.
			if (response.ok || response.status === 400 || response.status === 404) {
				return (await response.json()) as ForecastAnswer;
			}
			throw new Error("Forecast request failed");
		},
	});
