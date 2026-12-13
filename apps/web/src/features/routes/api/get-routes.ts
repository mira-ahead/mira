import { queryOptions } from "@tanstack/react-query";
import type { InferResponseType } from "hono/client";

import { api } from "@/lib/api-client";

export type Route = InferResponseType<
	typeof api.routes.$get,
	200
>["routes"][number];

export type RoutesQuery = { from: string; to: string } & (
	| { departAt: string }
	| { arriveBy: string }
);

export const routesQueryOptions = (query: RoutesQuery) =>
	queryOptions({
		queryKey: ["routes", query],
		queryFn: async ({ signal }) => {
			const response = await api.routes.$get({ query }, { init: { signal } });
			if (!response.ok) throw new Error(`API answered ${response.status}`);
			return (await response.json()).routes;
		},
		staleTime: 60_000,
		retry: 1,
	});
