import {
	type ElevatorCheck,
	hasVerifiedDependencies,
	type Route,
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
