import type { Route, TimeQuery } from "../../transit/transit";
import type { ResolvedJourney } from "../journey-context";
import {
	type Assessment,
	assess,
	type Check,
	type Eligible,
	eligibleAlternatives,
	routeDependencies,
	routeLabel,
	routeStops,
	toCheck,
	type UncertaintyReason,
	weakReasons,
} from "./evidence";
import {
	type AlternativeSummary,
	DEFAULT_STRATEGY,
	type ElevatorSummary,
	MAX_OPTIONS,
	MAX_SEARCHES,
	type OptionSummary,
	type ReviewDeps,
	type ReviewResult,
	type Strategy,
} from "./types";

const MINUTE_MS = 60_000;

const PARIS_TIME = new Intl.DateTimeFormat("fr-FR", {
	timeZone: "Europe/Paris",
	hour: "2-digit",
	minute: "2-digit",
	hourCycle: "h23",
});

const paris = (iso: string | null) =>
	iso === null ? null : PARIS_TIME.format(new Date(iso));
const MAX_CANDIDATES = 12;

const minutesBetween = (a: string | Date, b: string | Date) =>
	Math.round((new Date(a).getTime() - new Date(b).getTime()) / MINUTE_MS);

const checkRoute = async (
	deps: ReviewDeps,
	stops: { id: string; at: string | null }[],
	now: Date,
): Promise<Check[]> => {
	const ids = stops.map((stop) => stop.id);
	if (ids.length === 0) return [];
	const timed = stops.flatMap(({ id, at }) =>
		at === null ? [] : [{ id, at }],
	);
	const [elevators, forecasts] = await Promise.all([
		deps.readElevators(ids, now),
		timed.length > 0 ? deps.readForecasts(timed, now) : new Map(),
	]);
	const byId = new Map(elevators.map((elevator) => [elevator.id, elevator]));
	return stops.map(({ id, at }) =>
		toCheck(id, at, byId.get(id), at === null ? undefined : forecasts.get(id)),
	);
};

const summarizeCheck = (
	check: Check,
	assessment: Assessment,
	now: Date,
): ElevatorSummary => ({
	id: check.elevatorId,
	station: check.stationName,
	passageAt: check.at,
	passageAtParis: paris(check.at),
	state: check.state,
	reportedAt: check.reportedAt,
	reportedAtParis: paris(check.reportedAt),
	forecast: check.label,
	forecastMadeAt: check.madeAt,
	atRisk: assessment.risky.includes(check),
	issues: weakReasons(check, now),
});

const toTimeQueries = (
	strategy: Strategy,
	journey: ResolvedJourney,
	now: Date,
): TimeQuery[] => {
	const { departAt, arriveAt } = journey.context;
	const seen = new Set<string>();
	const queries: TimeQuery[] = [];
	for (const { anchor, shiftMinutes } of strategy.searches.slice(
		0,
		MAX_SEARCHES,
	)) {
		const shift = shiftMinutes * MINUTE_MS;
		const query: TimeQuery =
			anchor === "arrive_by"
				? { arriveBy: new Date(Date.parse(arriveAt) - shift) }
				: {
						departAt: new Date(
							Math.max(now.getTime(), Date.parse(departAt) - shift),
						),
					};
		const key = JSON.stringify(query);
		if (seen.has(key)) continue;
		seen.add(key);
		queries.push(query);
	}
	return queries;
};

const searchAlternatives = async (
	journey: ResolvedJourney,
	deps: ReviewDeps,
	strategy: Strategy,
	now: Date,
): Promise<{ routes: Route[]; failed: boolean }> => {
	const { originId, destinationId } = journey.context;
	if (!originId || !destinationId) return { routes: [], failed: false };
	const settled = await Promise.allSettled(
		toTimeQueries(strategy, journey, now).map((time) =>
			deps.findRoutes(originId, destinationId, time),
		),
	);
	const routes = new Map<string, Route>();
	for (const result of settled) {
		if (result.status !== "fulfilled") continue;
		for (const route of result.value) routes.set(route.id, route);
	}
	return {
		routes: [...routes.values()].slice(0, MAX_CANDIDATES),
		failed: settled.every((result) => result.status === "rejected"),
	};
};

const summarizeOption = (
	option: Eligible,
	journey: ResolvedJourney,
): OptionSummary => ({
	id: option.route.id,
	label: routeLabel(option.route),
	departShiftMinutes: minutesBetween(
		option.route.departAt,
		journey.context.departAt,
	),
	arriveShiftMinutes: minutesBetween(
		option.route.arriveAt,
		journey.context.arriveAt,
	),
	durationMinutes: option.route.durationMin,
	riskyElevators: option.assessment.risky.length,
	elevators: option.assessment.checks.length,
	weakElevators: option.assessment.weak.length,
	avoidsAtRiskElevators:
		option.advantage?.kind === "avoids"
			? option.advantage.elevatorIds.length
			: 0,
});

export const reviewJourney = async (
	journey: ResolvedJourney,
	deps: ReviewDeps,
	now: Date,
): Promise<ReviewResult> => {
	const { route } = journey.context;
	const steps = { routeAgent: false, critic: false };

	if (Date.parse(journey.context.arriveAt) < now.getTime()) {
		return {
			outcome: "uncertain",
			nextAction: "check_before_leaving",
			plan: { state: "uncertain", elevators: [] },
			uncertainty: ["journey_over"],
			steps,
		};
	}

	const dependencies =
		route.elevators.verification === "verified"
			? ({ verified: true, elevatorIds: route.elevators.ids } as const)
			: ({ verified: false } as const);
	const passages = new Map(
		route.elevators.verification === "verified"
			? (route.elevators.passages ?? []).map(({ id, at }) => [id, at])
			: [],
	);
	const planChecks = await checkRoute(
		deps,
		dependencies.verified
			? dependencies.elevatorIds.map((id) => ({
					id,
					at: passages.get(id) ?? null,
				}))
			: [],
		now,
	);
	const plan = assess(dependencies, planChecks, now);
	const planSummary = {
		state: plan.state,
		elevators: plan.checks.map((check) => summarizeCheck(check, plan, now)),
	};

	if (plan.state === "clear") {
		return {
			outcome: "keep",
			nextAction: "keep_current_plan",
			plan: planSummary,
			uncertainty: [],
			steps,
		};
	}

	const uncertain = (extra: UncertaintyReason[]): ReviewResult => ({
		outcome: "uncertain",
		nextAction: "check_before_leaving",
		plan: planSummary,
		uncertainty: [...new Set([...plan.reasons, ...extra])],
		steps,
	});

	const { originId, destinationId } = journey.context;
	if (!originId || !destinationId) {
		return uncertain(["journey_context_incomplete"]);
	}

	steps.routeAgent = true;
	const strategy = await deps
		.routeAgent({
			planState: plan.state,
			riskyCount: plan.risky.length,
			minutesUntilDeparture: minutesBetween(journey.context.departAt, now),
			journeyMinutes: minutesBetween(
				journey.context.arriveAt,
				journey.context.departAt,
			),
		})
		.catch((error) => {
			console.error("Route agent failed, using the default strategy", error);
			return DEFAULT_STRATEGY;
		});

	const { routes, failed } = await searchAlternatives(
		journey,
		deps,
		strategy,
		now,
	);
	if (failed) return uncertain(["route_search_unavailable"]);

	const candidates = await Promise.all(
		routes.map(async (alternative) => {
			const dependencies = routeDependencies(alternative);
			const checks = dependencies.verified
				? await checkRoute(deps, routeStops(alternative), now)
				: [];
			return {
				route: alternative,
				assessment: assess(dependencies, checks, now),
			};
		}),
	);
	const eligible = eligibleAlternatives(plan, candidates, route, {
		arriveBy: new Date(journey.context.arriveAt),
		notBefore: now,
	}).slice(0, MAX_OPTIONS);
	if (eligible.length === 0) return uncertain(["no_verified_alternative"]);

	const options = eligible.map((option) => summarizeOption(option, journey));
	steps.critic = true;
	const verdict = await deps
		.critic({
			plan: {
				state: plan.state,
				riskyElevators: plan.risky.length,
				weakElevators: plan.weak.length,
				reasons: plan.reasons,
			},
			options,
		})
		.catch((error) => {
			console.error("Critic failed", error);
			return undefined;
		});
	if (!verdict) return uncertain(["review_unavailable"]);
	if (verdict.chosenId === null) {
		return uncertain([
			verdict.reason === "clear_gain"
				? "no_verified_alternative"
				: verdict.reason,
		]);
	}

	const index = eligible.findIndex(
		(option) => option.route.id === verdict.chosenId,
	);
	const chosen = eligible[index];
	const summary = options[index];
	if (!chosen || !summary) return uncertain(["no_verified_alternative"]);

	const alternative: AlternativeSummary = {
		...summary,
		departAt: chosen.route.departAt,
		arriveAt: chosen.route.arriveAt,
		departAtParis: paris(chosen.route.departAt) ?? "",
		arriveAtParis: paris(chosen.route.arriveAt) ?? "",
		avoids:
			chosen.advantage?.kind === "avoids"
				? [
						...new Set(
							chosen.advantage.elevatorIds.map(
								(id) =>
									plan.checks.find((check) => check.elevatorId === id)
										?.stationName ?? "an elevator",
							),
						),
					]
				: [],
		elevatorSummaries: chosen.assessment.checks.map((check) =>
			summarizeCheck(check, chosen.assessment, now),
		),
	};
	return {
		outcome: "review_alternative",
		nextAction: "open_comparison",
		plan: planSummary,
		alternative,
		uncertainty: [...new Set([...plan.reasons, ...chosen.assessment.reasons])],
		steps,
	};
};
