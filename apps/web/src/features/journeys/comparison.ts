import { elevatorDependencies } from "../routes/dependencies";
import {
	type ElevatorCheck,
	hasVerifiedDependencies,
	LABEL_WORDS,
	type Route,
	riskWord,
} from "./alert-rule";

const STALE_AFTER_MS = 24 * 60 * 60 * 1000;

export type Evidence = "fresh" | "stale" | "missing";

export const evidenceOf = (at: string | null, now: string): Evidence => {
	if (at === null) return "missing";
	return Date.parse(now) - Date.parse(at) > STALE_AFTER_MS ? "stale" : "fresh";
};

export type CheckEvidence = {
	report: Evidence;
	forecast: Evidence;
};

export const checkEvidence = (
	check: ElevatorCheck,
	now: string,
): CheckEvidence => ({
	report: evidenceOf(check.reportedAt, now),
	forecast: evidenceOf(check.madeAt, now),
});

/**
 * One elevator at the time the traveller reaches it: the forecast when there is one,
 * else the latest status report, saying that the forecast is unavailable.
 */
export const checkWord = (check: ElevatorCheck, now: string): string => {
	if (check.risky) return riskWord(check);
	if (check.label) return LABEL_WORDS[check.label];
	const state = check.elevator?.state;
	const gap = "forecast unavailable for this time";
	if (state === "out_of_service") {
		return checkEvidence(check, now).report === "fresh"
			? `Reported out of service, ${gap}`
			: `Reported out of service over a day ago, ${gap}`;
	}
	if (state === "working") {
		const { report } = checkEvidence(check, now);
		if (report === "fresh") return `Reported working, ${gap}`;
		if (report === "stale") return `Reported working over a day ago, ${gap}`;
	}
	return `No recent status report, ${gap}`;
};

export type RouteChecks =
	| "unverified"
	| "elevator-free"
	| "unchecked"
	| "checked";

/** What the elevators of a route can show: nothing verified, none needed, no check back, or the checks. */
export function routeChecksOf(
	route: Route,
	checks: ElevatorCheck[],
): RouteChecks {
	const dependencies = elevatorDependencies(route);
	if (!dependencies.verified) return "unverified";
	if (dependencies.elevatorIds.length === 0) return "elevator-free";
	return checks.length === 0 ? "unchecked" : "checked";
}

export const isWeak = (check: ElevatorCheck, now: string) => {
	const { report, forecast } = checkEvidence(check, now);
	return report !== "fresh" || forecast !== "fresh";
};

type Candidate = { route: Route; checks: ElevatorCheck[] };

export type Advantage =
	| { kind: "avoids"; elevatorIds: string[] }
	| { kind: "fewer"; planned: number; alternative: number };

const atRisk = (checks: ElevatorCheck[]) =>
	checks.filter((check) => check.risky);

/**
 * What the alternative gains over the current plan, or null when it cannot be claimed.
 * An alternative with unverified dependencies never gets an advantage.
 */
export function advantageOf(
	planned: Candidate,
	alternative: Candidate,
): Advantage | null {
	if (!hasVerifiedDependencies(alternative.route, alternative.checks)) {
		return null;
	}
	const plannedRisk = atRisk(planned.checks);
	const alternativeRisk = atRisk(alternative.checks);
	if (alternativeRisk.length >= plannedRisk.length) return null;
	const kept = new Set(alternative.checks.map((check) => check.elevatorId));
	const avoided = plannedRisk
		.map((check) => check.elevatorId)
		.filter((id) => !kept.has(id));
	return avoided.length > 0
		? { kind: "avoids", elevatorIds: avoided }
		: {
				kind: "fewer",
				planned: plannedRisk.length,
				alternative: alternativeRisk.length,
			};
}

export const weakChecks = (
	candidates: Candidate[],
	now: string,
): ElevatorCheck[] =>
	candidates
		.flatMap(({ checks }) => checks)
		.filter((check) => isWeak(check, now));
