import type { InferResponseType } from "hono/client";

import type { Elevator } from "@/features/elevators/api/get-elevators";
import type { api } from "@/lib/api-client";

export type Route = InferResponseType<
	typeof api.routes.$get,
	200
>["routes"][number];

export type ElevatorCheck = {
	elevatorId: string;
	at: string;
	elevator: Elevator | null;
	label: "likely_available" | "uncertain" | "unavailable" | null;
	median: number | null;
	risky: boolean;
	/** When the elevator's latest report was made, if it has one. */
	reportedAt: string | null;
	/** When the forecast run was made, if there is a forecast. */
	madeAt: string | null;
};

export type Watch = {
	planned: Route;
	checks: ElevatorCheck[];
	risk: ElevatorCheck;
	better: { route: Route; checks: ElevatorCheck[] } | null;
	checkedAt: string;
};

/** How old the data behind a check is: the oldest report and forecast run used. */
export type Freshness = {
	reportedAt: string | null;
	forecastMadeAt: string | null;
};

/** What a check found, even when nothing is at risk. `watch` is null while all looks good. */
export type WatchResult = {
	checkedAt: string;
	freshness: Freshness;
	watch: Watch | null;
};

const oldest = (times: (string | null)[]) =>
	times
		.filter((time): time is string => time !== null)
		.sort((a, b) => Date.parse(a) - Date.parse(b))[0] ?? null;

/** The oldest data wins: a route is only as fresh as its stalest elevator. */
export const freshnessOf = (checks: ElevatorCheck[]): Freshness => ({
	reportedAt: oldest(checks.map((check) => check.reportedAt)),
	forecastMadeAt: oldest(checks.map((check) => check.madeAt)),
});

/** Each elevator of a route, with the time the user reaches it. */
export function elevatorStops(route: Route) {
	const reachedAt = new Map<string, string>();
	for (const step of route.steps) {
		if (step.elevatorId && !reachedAt.has(step.elevatorId)) {
			reachedAt.set(step.elevatorId, step.at);
		}
	}
	// A step names only the first elevator of a passage: the next ones share its time.
	// ponytail: elevators matched by station carry no step at all, so they are checked at departure.
	let at = route.departAt;
	return route.elevators.map((id) => {
		at = reachedAt.get(id) ?? at;
		return { id, at };
	});
}

/** Below "Likely available" when the user reaches it, or reported out of service. */
export const isRisky = (
	label: ElevatorCheck["label"],
	state: Elevator["state"] | undefined,
) =>
	state === "out_of_service" ||
	(label !== null && label !== "likely_available");

export const routeLines = (route: Route) =>
	route.steps.flatMap((step) =>
		step.type === "ride" && step.line ? [step.line] : [],
	);

// ponytail: Route steps carry the line code, not its mode, so "Line 14" rather than "Metro 14".
export const routeName = (route: Route) =>
	`Line ${routeLines(route).join(" + ")}`;

const riskCount = (checks: ElevatorCheck[]) =>
	checks.filter((check) => check.risky).length;

/** Fewest risky elevators first, then the latest departure. */
export function pickBetter(
	planned: { route: Route; checks: ElevatorCheck[] },
	alternatives: { route: Route; checks: ElevatorCheck[] }[],
) {
	const plannedLines = routeLines(planned.route).join("+");
	const [best] = alternatives
		.filter(
			({ route }) =>
				route.id !== planned.route.id &&
				routeLines(route).join("+") !== plannedLines,
		)
		.sort(
			(a, b) =>
				riskCount(a.checks) - riskCount(b.checks) ||
				Date.parse(b.route.departAt) - Date.parse(a.route.departAt),
		);
	return best && riskCount(best.checks) < riskCount(planned.checks)
		? best
		: null;
}

/** 0 = fine, 1 = at risk (uncertain, no recent data), 2 = unavailable or out of service. */
export type Severity = 0 | 1 | 2;

export const severity = (
	check: Pick<ElevatorCheck, "label" | "elevator" | "risky">,
): Severity => {
	if (!check.risky) return 0;
	return check.elevator?.state === "out_of_service" ||
		check.label === "unavailable"
		? 2
		: 1;
};

/**
 * Dismissed alerts, by `journeyId:elevatorId`, with how bad it was when kept.
 * The first version stored bare keys: those count as the worst level, so they
 * stay suppressed as before.
 */
export function parseDismissed(value: unknown): Record<string, Severity> {
	if (Array.isArray(value)) {
		return Object.fromEntries(
			value.filter((key) => typeof key === "string").map((key) => [key, 2]),
		);
	}
	if (value && typeof value === "object") {
		return Object.fromEntries(
			Object.entries(value).filter(([, level]) => level === 1 || level === 2),
		);
	}
	return {};
}

/**
 * The risk to raise now: the first at-risk elevator that was never dismissed, or
 * that got materially worse since it was (a higher severity than when kept).
 * Unchanged or improved conditions stay suppressed.
 */
export function pendingRisk(
	checks: ElevatorCheck[],
	dismissedAt: (elevatorId: string) => Severity | undefined,
): { risk: ElevatorCheck; reopened: boolean } | null {
	const risky = checks
		.filter((check) => check.risky)
		.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
	for (const risk of risky) {
		const kept = dismissedAt(risk.elevatorId);
		if (kept === undefined) return { risk, reopened: false };
		if (severity(risk) > kept) return { risk, reopened: true };
	}
	return null;
}
