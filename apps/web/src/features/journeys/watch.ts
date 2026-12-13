import {
	type QueryClient,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";

import { useState } from "react";
import { elevatorQueryOptions } from "@/features/elevators/api/get-elevators";
import { forecastQueryOptions } from "@/features/forecast/api/get-forecast";
import { api } from "@/lib/api-client";
import type { ReviewedAlternative } from "../ask-mira/review-alternative";
import { elevatorDependencies } from "../routes/dependencies";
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
				queryClient
					.fetchQuery({ ...elevatorQueryOptions(id), staleTime: 0 })
					.catch(() => null),
				queryClient
					.fetchQuery({ ...forecastQueryOptions(id, at), staleTime: 0 })
					.catch(() => null),
			]);
			// 400 (past the 24 h window) and 404 (no forecast) give no label.
			const label = forecast && "label" in forecast ? forecast.label : null;
			return {
				elevatorId: id,
				at,
				elevator,
				label,
				median: forecast && "median" in forecast ? forecast.median : null,
				risky: isRisky(label, elevator?.state),
				reportedAt: elevator?.reportedAt ?? null,
				madeAt: forecast && "madeAt" in forecast ? forecast.madeAt : null,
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
	if (!response.ok) throw new Error(`Routes API answered ${response.status}`);
	const { routes } = (await response.json()) as { routes: Route[] };
	if (!Array.isArray(routes)) throw new Error("Missing routes");
	return routes;
}

async function findAlternatives(
	journey: SavedJourney,
	reviewed?: ReviewedAlternative,
) {
	const results = await Promise.allSettled([
		searchRoutes(journey, "arriveBy", journey.arriveBy ?? journey.arriveAt),
		searchRoutes(journey, "departAt", reviewed?.departAt ?? journey.departAt),
	]);
	const routes = results.flatMap((result) =>
		result.status === "fulfilled" ? result.value : [],
	);
	return {
		routes: [...new Map(routes.map((route) => [route.id, route])).values()],
		incomplete: results.some((result) => result.status === "rejected"),
	};
}

export async function watchJourney(
	queryClient: QueryClient,
	journey: SavedJourney,
	reviewed?: ReviewedAlternative,
	searchUnconfirmed = false,
): Promise<WatchResult | null> {
	const planned = journey.route as Route;
	if (Date.parse(journey.arriveAt) < Date.now()) return null;
	const checks = elevatorDependencies(planned).verified
		? await checkRoute(queryClient, planned)
		: [];
	const freshness = freshnessOf(checks);
	const checkedAt = new Date().toISOString();
	const risk = checks
		.filter((check) => check.risky)
		.sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0];
	const verification = verificationOf(planned, checks);
	// A review link can open an alternative for a plan that is only unconfirmed,
	// so a reviewed route is searched even when no elevator is at risk.
	if (!risk && !reviewed && !searchUnconfirmed) {
		return { checks, checkedAt, freshness, verification, watch: null };
	}
	if (!risk && isConfirmed(planned, checks, new Date(checkedAt))) {
		return { checks, checkedAt, freshness, verification, watch: null };
	}
	const { routes, incomplete } = await findAlternatives(journey, reviewed);
	const candidates = await Promise.all(
		routes
			.filter(
				(route) =>
					route.id !== planned.id &&
					elevatorDependencies(route).verified &&
					Date.parse(route.departAt) >= Date.now(),
			)
			.map(async (route) => ({
				route,
				checks: await checkRoute(queryClient, route),
			})),
	);
	const alternatives = candidates.filter(
		({ route, checks }) =>
			isConfirmed(route, checks, new Date(checkedAt)) &&
			checks.every(
				(check) =>
					check.elevator?.state === "working" &&
					check.label === "likely_available",
			),
	);
	const better = reviewed
		? (alternatives.find(
				({ route }) =>
					route.id === reviewed.routeId &&
					Date.parse(route.departAt) === Date.parse(reviewed.departAt),
			) ?? null)
		: risk
			? pickBetter({ route: planned, checks }, alternatives, journey.arriveBy)
			: (alternatives.sort(
					(a, b) => Date.parse(a.route.arriveAt) - Date.parse(b.route.arriveAt),
				)[0] ?? null);
	if (!risk && !better && !searchUnconfirmed && !incomplete) {
		return { checks, checkedAt, freshness, verification, watch: null };
	}
	return {
		checks,
		checkedAt,
		freshness,
		verification,
		watch: {
			planned,
			checks,
			alternativesFailed: incomplete && !better,
			risk: risk ?? null,
			better,
			checkedAt,
		},
	};
}

export function useJourneyWatch(
	journey: SavedJourney,
	reviewed?: ReviewedAlternative,
) {
	const queryClient = useQueryClient();
	const [searchUnconfirmed, setSearchUnconfirmed] = useState(false);
	const query = useQuery({
		queryKey: [
			"journey-watch",
			journey.id,
			(journey.route as Route).id,
			journey.departAt,
			journey.arriveBy,
			reviewed?.routeId,
			reviewed?.departAt,
			searchUnconfirmed,
		],
		queryFn: () =>
			watchJourney(queryClient, journey, reviewed, searchUnconfirmed),
		staleTime: TEN_MINUTES,
		refetchOnMount: "always",
		refetchInterval: TEN_MINUTES,
		retry: 1,
	});
	const watch = query.data?.watch;
	const pending = watch?.risk ? pendingAlert(journey.id, watch.checks) : null;
	return {
		...query,
		pending,
		searchAlternatives: () => setSearchUnconfirmed(true),
	};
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

export function resetKeptPlan(journeyId: string) {
	const dismissed = readDismissed();
	for (const key of Object.keys(dismissed))
		if (key.startsWith(`${journeyId}:`)) delete dismissed[key];
	try {
		localStorage.setItem(DISMISSED_KEY, JSON.stringify(dismissed));
	} catch {}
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
