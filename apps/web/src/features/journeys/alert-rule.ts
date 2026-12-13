import type { InferResponseType } from "hono/client";
import { MODE_NAMES } from "@/components/transit/line-badge";
import type { Elevator } from "@/features/elevators/api/get-elevators";
import type { api } from "@/lib/api-client";

import { elevatorDependencies } from "../routes/dependencies";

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
	reportedAt: string | null;
	madeAt: string | null;
};

export type Watch = {
	alternativesFailed: boolean;
	planned: Route;
	checks: ElevatorCheck[];
	/** The earliest at-risk elevator, or null when the plan is only unconfirmed. */
	risk: ElevatorCheck | null;
	better: { route: Route; checks: ElevatorCheck[] } | null;
	checkedAt: string;
};

export type Freshness = {
	reportedAt: string | null;
	forecastMadeAt: string | null;
};

export type Verification = "verified" | "unverified" | "elevator-free";

export type WatchResult = {
	checks: ElevatorCheck[];
	checkedAt: string;
	freshness: Freshness;
	verification: Verification;
	watch: Watch | null;
};

const oldest = (times: (string | null)[]) =>
	times
		.filter((time): time is string => time !== null)
		.sort((a, b) => Date.parse(a) - Date.parse(b))[0] ?? null;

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
	const ids = [...new Set([...route.elevators, ...reachedAt.keys()])];
	return ids.map((id) => {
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

/** "Bus 91", "Metro 14 + Bus 89"; "Line 14" for a route saved before steps carried their mode. */
export const routeName = (route: Route) =>
	route.steps
		.flatMap((step) =>
			step.type === "ride" && step.line
				? [`${step.mode ? MODE_NAMES[step.mode] : "Line"} ${step.line}`]
				: [],
		)
		.join(" + ");

const riskCount = (checks: ElevatorCheck[]) =>
	checks.filter((check) => check.risky).length;

/** A forecast label, or a report that names a state: a stale "no recent data" proves nothing. */
export const hasEvidence = (check: ElevatorCheck) =>
	check.label !== null ||
	(check.elevator !== null &&
		check.elevator.state !== "no_recent_data" &&
		check.reportedAt !== null);

export function hasVerifiedDependencies(route: Route, checks: ElevatorCheck[]) {
	const dependencies = elevatorDependencies(route);
	return (
		dependencies.verified &&
		dependencies.elevatorIds.every((id) =>
			checks.some((check) => check.elevatorId === id && hasEvidence(check)),
		)
	);
}

const STALE_AFTER_MS = 24 * 60 * 60 * 1000;

const isStale = (time: string | null, now: Date) =>
	time === null ||
	!Number.isFinite(Date.parse(time)) ||
	now.getTime() - Date.parse(time) > STALE_AFTER_MS;

/** Same bar as the server review: a missing or day-old report or forecast, or sources that disagree. */
export const isWeak = (check: ElevatorCheck, now: Date) => {
	const state = check.elevator?.state;
	return (
		isStale(check.reportedAt, now) ||
		state === "no_recent_data" ||
		isStale(check.madeAt, now) ||
		(state === "working" && check.label === "unavailable") ||
		(state === "out_of_service" && check.label === "likely_available")
	);
};

/** An alternative Mira can still stand behind: verified dependencies, all evidence fresh and consistent. */
export const isConfirmed = (route: Route, checks: ElevatorCheck[], now: Date) =>
	hasVerifiedDependencies(route, checks) &&
	checks.every((check) => !isWeak(check, now));

export function verificationOf(
	route: Route,
	checks: ElevatorCheck[],
): Verification {
	const dependencies = elevatorDependencies(route);
	if (!dependencies.verified) return "unverified";
	if (dependencies.elevatorIds.length === 0) return "elevator-free";
	return hasVerifiedDependencies(route, checks) ? "verified" : "unverified";
}

export function arrivalOverrun(arriveAt: string, arriveBy?: string) {
	return arriveBy
		? Math.max(0, Date.parse(arriveAt) - Date.parse(arriveBy))
		: 0;
}

export function pickBetter(
	planned: { route: Route; checks: ElevatorCheck[] },
	alternatives: { route: Route; checks: ElevatorCheck[] }[],
	arriveBy?: string,
) {
	const plannedLines = routeLines(planned.route).join("+");
	const [best] = alternatives
		.filter(
			({ route, checks }) =>
				route.id !== planned.route.id &&
				routeLines(route).join("+") !== plannedLines &&
				hasVerifiedDependencies(route, checks),
		)
		.sort(
			(a, b) =>
				riskCount(a.checks) - riskCount(b.checks) ||
				arrivalOverrun(a.route.arriveAt, arriveBy) -
					arrivalOverrun(b.route.arriveAt, arriveBy) ||
				Date.parse(b.route.departAt) - Date.parse(a.route.departAt),
		);
	return best && riskCount(best.checks) < riskCount(planned.checks)
		? best
		: null;
}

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

// Version 1 stored bare keys: they count as the worst level so they stay suppressed.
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

export const LABEL_WORDS = {
	likely_available: "likely available",
	uncertain: "uncertain",
	unavailable: "unavailable",
} as const;

export const riskWord = (check: ElevatorCheck) =>
	check.elevator?.state === "out_of_service"
		? "out of service"
		: LABEL_WORDS[check.label ?? "uncertain"];
