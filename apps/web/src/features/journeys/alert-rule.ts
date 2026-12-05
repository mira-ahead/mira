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
};

export type Watch = {
	planned: Route;
	checks: ElevatorCheck[];
	risk: ElevatorCheck;
	better: { route: Route; checks: ElevatorCheck[] } | null;
	checkedAt: string;
};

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
