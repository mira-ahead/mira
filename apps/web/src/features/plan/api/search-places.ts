import { queryOptions } from "@tanstack/react-query";
import type { InferResponseType } from "hono/client";

import { api } from "@/lib/api-client";

export type Place = InferResponseType<
	typeof api.places.$get,
	200
>["places"][number];

export const placesQueryOptions = (q: string) =>
	queryOptions({
		queryKey: ["places", q],
		queryFn: async ({ signal }) => {
			const response = await api.places.$get(
				{ query: { q } },
				{ init: { signal } },
			);
			if (!response.ok) throw new Error(`API answered ${response.status}`);
			return (await response.json()).places;
		},
		enabled: q.length >= 2,
		staleTime: 5 * 60_000,
	});
