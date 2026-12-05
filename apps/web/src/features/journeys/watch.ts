import {
	type QueryClient,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";

import { elevatorQueryOptions } from "@/features/elevators/api/get-elevators";
import { forecastQueryOptions } from "@/features/forecast/api/get-forecast";
import { api } from "@/lib/api-client";

import {
	type ElevatorCheck,
	elevatorStops,
	isRisky,
	pickBetter,
	type Route,
	type Watch,
} from "./alert-rule";
import type { SavedJourney } from "./store";

const TEN_MINUTES = 10 * 60 * 1000;
const DISMISSED_KEY = "mira.dismissed-alerts";

async function checkRoute(
	queryClient: QueryClient,
	route: Route,
): Promise<ElevatorCheck[]> {
	return Promise.all(
		elevatorStops(route).map(async ({ id, at }) => {
			const [elevator, forecast] = await Promise.all([
				queryClient.fetchQuery(elevatorQueryOptions(id)),
				queryClient.fetchQuery(forecastQueryOptions(id, at)),
			]);
			// 400 (past the 24 h window) and 404 (no forecast) give no label.
			const label = "label" in forecast ? forecast.label : null;
			return {
				elevatorId: id,
				at,
				elevator,
				label,
				median: "median" in forecast ? forecast.median : null,
				risky: isRisky(label, elevator?.state),
			};
		}),
	);
}

async function findAlternatives(journey: SavedJourney): Promise<Route[]> {
	const url = api.routes.$url();
	url.searchParams.set("from", journey.from.id);
	url.searchParams.set("to", journey.to.id);
	url.searchParams.set("arriveBy", journey.arriveAt);
	const response = await fetch(url);
	if (!response.ok) return [];
	const { routes } = (await response.json()) as { routes: Route[] };
	return routes;
}

export async function watchJourney(
	queryClient: QueryClient,
	journey: SavedJourney,
): Promise<Watch | null> {
	const planned = journey.route as Route;
	if (Date.parse(journey.arriveAt) < Date.now()) return null;
	const checks = await checkRoute(queryClient, planned);
	const risk = checks
		.filter((check) => check.risky)
		.sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0];
	if (!risk) return null;
	const alternatives = await Promise.all(
		(await findAlternatives(journey)).map(async (route) => ({
			route,
			checks: await checkRoute(queryClient, route),
		})),
	);
	return {
		planned,
		checks,
		risk,
		better: pickBetter({ route: planned, checks }, alternatives),
		checkedAt: new Date().toISOString(),
	};
}

/** Checks the journey on load and every 10 minutes. Never changes it. */
export function useJourneyWatch(journey: SavedJourney) {
	const queryClient = useQueryClient();
	return useQuery({
		queryKey: ["journey-watch", journey.id],
		queryFn: () => watchJourney(queryClient, journey),
		staleTime: TEN_MINUTES,
		refetchInterval: TEN_MINUTES,
	});
}

const alertKey = (journeyId: string, elevatorId: string) =>
	`${journeyId}:${elevatorId}`;

function readDismissed(): string[] {
	try {
		const parsed: unknown = JSON.parse(
			localStorage.getItem(DISMISSED_KEY) ?? "[]",
		);
		return Array.isArray(parsed) ? parsed : [];
	} catch {
		return [];
	}
}

export const isDismissed = (journeyId: string, elevatorId: string) =>
	readDismissed().includes(alertKey(journeyId, elevatorId));

/** One alert per elevator and journey: once kept, it is not raised again. */
export function dismissAlert(journeyId: string, elevatorId: string) {
	try {
		localStorage.setItem(
			DISMISSED_KEY,
			JSON.stringify([...readDismissed(), alertKey(journeyId, elevatorId)]),
		);
	} catch {}
}

export const LABEL_WORDS = {
	likely_available: "likely available",
	uncertain: "uncertain",
	unavailable: "unavailable",
} as const;

export const riskWord = (check: ElevatorCheck) =>
	check.elevator?.state === "out_of_service"
		? "out of service"
		: LABEL_WORDS[check.label ?? "uncertain"];
