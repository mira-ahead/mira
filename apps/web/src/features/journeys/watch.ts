import {
	type QueryClient,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";

import { elevatorQueryOptions } from "@/features/elevators/api/get-elevators";
import { forecastQueryOptions } from "@/features/forecast/api/get-forecast";
import { api } from "@/lib/api-client";
import type { ReviewedAlternative } from "../ask-mira/review-alternative";
import {
	type ElevatorCheck,
	elevatorStops,
	freshnessOf,
	isConfirmed,
	isRisky,
	parseDismissed,
	pendingRisk,
	pickBetter,
	type Route,
	type Severity,
	severity,
	verificationOf,
	type WatchResult,
} from "./alert-rule";
import { DISMISSED_KEY } from "./dismissed-alerts";
import type { SavedJourney } from "./store";

const TEN_MINUTES = 10 * 60 * 1000;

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

async function searchRoutes(
	journey: SavedJourney,
	time: "arriveBy" | "departAt",
	at: string,
): Promise<Route[]> {
	const url = api.routes.$url();
	url.searchParams.set("from", journey.from.id);
	url.searchParams.set("to", journey.to.id);
	url.searchParams.set(time, at);
	const response = await fetch(url);
	if (!response.ok) return [];
	const { routes } = (await response.json()) as { routes: Route[] };
	return routes;
}

async function findAlternatives(
	journey: SavedJourney,
	reviewed?: ReviewedAlternative,
): Promise<Route[]> {
	const [byArrival, byDeparture] = await Promise.all([
		searchRoutes(journey, "arriveBy", journey.arriveAt),
		reviewed ? searchRoutes(journey, "departAt", reviewed.departAt) : [],
	]);
	return [
		...new Map([...byArrival, ...byDeparture].map((r) => [r.id, r])).values(),
	];
}

export async function watchJourney(
	queryClient: QueryClient,
	journey: SavedJourney,
	reviewed?: ReviewedAlternative,
): Promise<WatchResult | null> {
	const planned = journey.route as Route;
	if (Date.parse(journey.arriveAt) < Date.now()) return null;
	const checks = await checkRoute(queryClient, planned);
	const freshness = freshnessOf(checks);
	const checkedAt = new Date().toISOString();
	const risk = checks
		.filter((check) => check.risky)
		.sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0];
	const verification = verificationOf(planned, checks);
	// A review link can open an alternative for a plan that is only unconfirmed,
	// so a reviewed route is searched even when no elevator is at risk.
	if (!risk && !reviewed) {
		return { checkedAt, freshness, verification, watch: null };
	}
	if (!risk && isConfirmed(planned, checks, new Date(checkedAt))) {
		return { checkedAt, freshness, verification, watch: null };
	}
	const alternatives = await Promise.all(
		(await findAlternatives(journey, reviewed)).map(async (route) => ({
			route,
			checks: await checkRoute(queryClient, route),
		})),
	);
	const better = reviewed
		? (alternatives.find(
				({ route, checks }) =>
					route.id === reviewed.routeId &&
					isConfirmed(route, checks, new Date(checkedAt)),
			) ?? null)
		: pickBetter({ route: planned, checks }, alternatives);
	if (!risk && !better) {
		return { checkedAt, freshness, verification, watch: null };
	}
	return {
		checkedAt,
		freshness,
		verification,
		watch: { planned, checks, risk: risk ?? null, better, checkedAt },
	};
}

export function useJourneyWatch(
	journey: SavedJourney,
	reviewed?: ReviewedAlternative,
) {
	const queryClient = useQueryClient();
	return useQuery({
		queryKey: ["journey-watch", journey.id, reviewed?.routeId ?? null],
		queryFn: () => watchJourney(queryClient, journey, reviewed),
		staleTime: TEN_MINUTES,
		refetchInterval: TEN_MINUTES,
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

export function pendingAlert(journeyId: string, checks: ElevatorCheck[]) {
	const dismissed = readDismissed();
	return pendingRisk(
		checks,
		(elevatorId) => dismissed[alertKey(journeyId, elevatorId)],
	);
}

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

/** Whether the user chose to keep the plan after Mira flagged a risk on it. */
export function hasKeptPlan(journeyId: string) {
	return Object.keys(readDismissed()).some((key) =>
		key.startsWith(`${journeyId}:`),
	);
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
