import type { Elevator, ElevatorState } from "../../elevators/elevators";
import type { ForecastLabel } from "../../forecasts/forecasts";
import type { Route } from "../../transit/transit";

// Mirrors apps/web/src/features/journeys/{alert-rule,comparison}.ts and routes/dependencies.ts.
const STALE_AFTER_MS = 24 * 60 * 60 * 1000;

export type Evidence = "fresh" | "stale" | "missing";

export type Check = {
	elevatorId: string;
	stationName: string | null;
	at: string | null;
	state: ElevatorState | null;
	reportedAt: string | null;
	label: ForecastLabel | null;
	median: number | null;
	madeAt: string | null;
};

export type UncertaintyReason =
	| "dependencies_unverified"
	| "missing_report"
	| "stale_report"
	| "missing_forecast"
	| "stale_forecast"
	| "contradictory_evidence"
	| "passage_time_unknown"
	| "journey_context_incomplete"
	| "route_search_unavailable"
	| "no_verified_alternative"
	| "review_unavailable"
	| "trade_off_too_large"
	| "evidence_insufficient"
	| "journey_over";

export type PlanState = "clear" | "risky" | "uncertain";

export type Assessment = {
	state: PlanState;
	checks: Check[];
	risky: Check[];
	weak: Check[];
	verified: boolean;
	reasons: UncertaintyReason[];
};

export const evidenceOf = (at: string | null, now: Date): Evidence => {
	if (at === null) return "missing";
	return now.getTime() - Date.parse(at) > STALE_AFTER_MS ? "stale" : "fresh";
};

export const isRisky = (check: Check) =>
	check.state === "out_of_service" ||
	(check.label !== null && check.label !== "likely_available");

export const hasEvidence = (check: Check) =>
	check.label !== null ||
	(check.state !== null &&
		check.state !== "no_recent_data" &&
		check.reportedAt !== null);

export const isContradictory = (check: Check) =>
	(check.state === "working" && check.label === "unavailable") ||
	(check.state === "out_of_service" && check.label === "likely_available");

export const weakReasons = (check: Check, now: Date): UncertaintyReason[] => {
	const reasons: UncertaintyReason[] = [];
	const report = evidenceOf(check.reportedAt, now);
	if (report === "missing") reasons.push("missing_report");
	else if (report === "stale" || check.state === "no_recent_data") {
		reasons.push("stale_report");
	}
	if (check.at === null) reasons.push("passage_time_unknown");
	else {
		const forecast = evidenceOf(check.madeAt, now);
		if (forecast === "missing") reasons.push("missing_forecast");
		else if (forecast === "stale") reasons.push("stale_forecast");
	}
	if (isContradictory(check)) reasons.push("contradictory_evidence");
	return reasons;
};

export type Dependencies =
	| { verified: true; elevatorIds: string[] }
	| { verified: false };

export const routeDependencies = (
	route: Pick<Route, "steps" | "elevators" | "elevatorFree">,
): Dependencies => {
	if (route.elevatorFree === true && route.elevators.length === 0) {
		return { verified: true, elevatorIds: [] };
	}
	const stepIds = route.steps.flatMap((step) =>
		step.type === "elevator" && step.elevatorId ? [step.elevatorId] : [],
	);
	if (stepIds.length === 0) return { verified: false };
	return {
		verified: true,
		elevatorIds: [...new Set([...stepIds, ...route.elevators])],
	};
};

export const routeStops = (
	route: Pick<Route, "steps" | "elevators">,
): { id: string; at: string | null }[] => {
	const reachedAt = new Map<string, string>();
	for (const step of route.steps) {
		if (step.elevatorId && !reachedAt.has(step.elevatorId)) {
			reachedAt.set(step.elevatorId, step.at);
		}
	}
	const ids = [...new Set([...route.elevators, ...reachedAt.keys()])];
	// No step for an elevator means no known passage time: never borrow another one.
	return ids.map((id) => ({ id, at: reachedAt.get(id) ?? null }));
};

export const routeLabel = (route: Pick<Route, "steps">) => {
	const lines = route.steps.flatMap((step) =>
		step.type === "ride" && step.line ? [step.line] : [],
	);
	return lines.length > 0 ? `Line ${lines.join(" + ")}` : "Planned route";
};

export const toCheck = (
	elevatorId: string,
	at: string | null,
	elevator: Elevator | undefined,
	forecast:
		| { label: ForecastLabel; median: number; madeAt: string }
		| undefined,
): Check => ({
	elevatorId,
	stationName: elevator?.stationName ?? null,
	at,
	state: elevator?.state ?? null,
	reportedAt: elevator?.reportedAt ?? null,
	label: forecast?.label ?? null,
	median: forecast?.median ?? null,
	madeAt: forecast?.madeAt ?? null,
});

export const assess = (
	dependencies: Dependencies,
	checks: Check[],
	now: Date,
): Assessment => {
	if (!dependencies.verified) {
		return {
			state: "uncertain",
			checks,
			risky: [],
			weak: [],
			verified: false,
			reasons: ["dependencies_unverified"],
		};
	}
	const covered = dependencies.elevatorIds.every((id) =>
		checks.some((check) => check.elevatorId === id && hasEvidence(check)),
	);
	const risky = checks.filter(isRisky);
	const weak = checks.filter((check) => weakReasons(check, now).length > 0);
	const reasons = [
		...new Set([
			...checks.flatMap((check) => weakReasons(check, now)),
			...(covered ? [] : (["missing_report"] as const)),
		]),
	];
	const state: PlanState =
		risky.length > 0
			? "risky"
			: weak.length > 0 || !covered
				? "uncertain"
				: "clear";
	return { state, checks, risky, weak, verified: covered, reasons };
};

export type Candidate = { route: Route; assessment: Assessment };

export type Advantage =
	| { kind: "avoids"; elevatorIds: string[] }
	| { kind: "fewer"; planned: number; alternative: number };

export const advantageOf = (
	planned: Assessment,
	alternative: Assessment,
): Advantage | null => {
	if (!alternative.verified) return null;
	if (alternative.risky.length >= planned.risky.length) return null;
	const kept = new Set(alternative.checks.map((check) => check.elevatorId));
	const avoided = planned.risky
		.map((check) => check.elevatorId)
		.filter((id) => !kept.has(id));
	return avoided.length > 0
		? { kind: "avoids", elevatorIds: avoided }
		: {
				kind: "fewer",
				planned: planned.risky.length,
				alternative: alternative.risky.length,
			};
};

export type Eligible = Candidate & { advantage: Advantage | null };

export const eligibleAlternatives = (
	planned: Assessment,
	candidates: Candidate[],
	plannedRoute: { id?: string; label: string },
	constraints: { arriveBy: Date; notBefore: Date },
): Eligible[] =>
	candidates
		.filter(({ route, assessment }) => {
			if (
				plannedRoute.id !== undefined
					? route.id === plannedRoute.id
					: routeLabel(route) === plannedRoute.label
			) {
				return false;
			}
			if (Date.parse(route.arriveAt) > constraints.arriveBy.getTime()) {
				return false;
			}
			if (Date.parse(route.departAt) < constraints.notBefore.getTime()) {
				return false;
			}
			if (!assessment.verified || assessment.weak.length > 0) return false;
			const better = assessment.risky.length < planned.risky.length;
			const moreCertain =
				planned.state === "uncertain" && assessment.state === "clear";
			return better || moreCertain;
		})
		.map((candidate) => ({
			...candidate,
			advantage: advantageOf(planned, candidate.assessment),
		}))
		.sort(
			(a, b) =>
				a.assessment.risky.length - b.assessment.risky.length ||
				Date.parse(b.route.departAt) - Date.parse(a.route.departAt),
		);
