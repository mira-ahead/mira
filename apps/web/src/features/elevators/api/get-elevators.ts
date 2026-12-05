import { queryOptions } from "@tanstack/react-query";
import type { InferResponseType } from "hono/client";

import { api } from "@/lib/api-client";

export type Elevator = InferResponseType<
	(typeof api.elevators)[":id"]["$get"],
	200
>;

export const elevatorsQueryOptions = queryOptions({
	queryKey: ["elevators"],
	queryFn: async ({ signal }) => {
		const response = await api.elevators.$get(undefined, { init: { signal } });
		if (!response.ok) throw new Error(`API answered ${response.status}`);
		return response.json();
	},
});

export const elevatorQueryOptions = (id: string) =>
	queryOptions({
		queryKey: ["elevators", id],
		queryFn: async ({ signal }) => {
			const response = await api.elevators[":id"].$get(
				{ param: { id: encodeURIComponent(id) } },
				{ init: { signal } },
			);
			if (response.ok) return response.json();
			if (response.status === 404) return null;
			throw new Error("Elevator request failed");
		},
	});
