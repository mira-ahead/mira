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
	freshnessOf,
	isRisky,
	parseDismissed,
	pendingRisk,
	pickBetter,
	type Route,
	type Severity,
	severity,
	type WatchResult,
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
				reportedAt: elevator?.reportedAt ?? null,
				madeAt: "madeAt" in forecast ? forecast.madeAt : null,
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

/** Null once the journey has arrived: there is nothing left to watch. */
export async function watchJourney(
	queryClient: QueryClient,
	journey: SavedJourney,
): Promise<WatchResult | null> {
	const planned = journey.route as Route;
	if (Date.parse(journey.arriveAt) < Date.now()) return null;
	const checks = await checkRoute(queryClient, planned);
	const freshness = freshnessOf(checks);
	const checkedAt = new Date().toISOString();
	const risk = checks
		.filter((check) => check.risky)
		.sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0];
	if (!risk) return { checkedAt, freshness, watch: null };
	const alternatives = await Promise.all(
		(await findAlternatives(journey)).map(async (route) => ({
			route,
			checks: await checkRoute(queryClient, route),
		})),
	);
	return {
		checkedAt,
		freshness,
		watch: {
			planned,
			checks,
			risk,
			better: pickBetter({ route: planned, checks }, alternatives),
			checkedAt,
		},
	};
}

/**
 * Checks the journey on load and every 10 minutes, only while a screen that
 * watches it is open: there are no background or push checks. Never changes it.
 */
export function useJourneyWatch(journey: SavedJourney) {
	const queryClient = useQueryClient();
	return useQuery({
		queryKey: ["journey-watch", journey.id],
		queryFn: () => watchJourney(queryClient, journey),
		staleTime: TEN_MINUTES,
		refetchInterval: TEN_MINUTES,
		// Say so quickly when the check fails, instead of three silent retries.
		retry: 1,
	});
}

const alertKey = (journeyId: string, elevatorId: string) =>
	`${journeyId}:${elevatorId}`;

function readDismissed() {
	try {
		return parseDismissed(
			JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? "[]"),
		);
	} catch {
		return {};
	}
}

/**
 * The alert to raise for a journey: a new at-risk elevator, or a dismissed one
 * that got materially worse since.
 */
export function pendingAlert(journeyId: string, checks: ElevatorCheck[]) {
	const dismissed = readDismissed();
	return pendingRisk(
		checks,
		(elevatorId) => dismissed[alertKey(journeyId, elevatorId)],
	);
}

/** "Keep plan": every at-risk elevator is kept at its current severity, until one gets worse. */
export function keepPlan(journeyId: string, checks: ElevatorCheck[]) {
	const dismissed: Record<string, Severity> = readDismissed();
	for (const check of checks) {
		if (check.risky)
			dismissed[alertKey(journeyId, check.elevatorId)] = severity(check);
	}
	try {
		localStorage.setItem(DISMISSED_KEY, JSON.stringify(dismissed));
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
