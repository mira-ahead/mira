import type { InferResponseType } from "hono/client";

import { api } from "@/lib/api-client";

export type JourneyRisk = InferResponseType<
	typeof api.journeys.risk.$post,
	200
>;

export class JourneyRiskError extends Error {
	constructor(
		readonly status: number,
		readonly code: string,
	) {
		super(code);
	}
}

export const getJourneyRisk = async (
	elevatorIds: string[],
	at: string,
): Promise<JourneyRisk> => {
	const response = await api.journeys.risk.$post(undefined, {
		init: {
			body: JSON.stringify({ elevatorIds, at }),
			headers: { "Content-Type": "application/json" },
		},
	});
	if (response.ok) return response.json();
	const body = (await response.json().catch(() => undefined)) as
		| { error?: string }
		| undefined;
	throw new JourneyRiskError(response.status, body?.error ?? "unknown_error");
};
