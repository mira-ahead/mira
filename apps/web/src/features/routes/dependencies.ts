import type { Route } from "./api/get-routes";

export type ElevatorDependencies =
	| { verified: true; elevatorIds: string[] }
	| { verified: false };

/**
 * Elevator dependencies a route can vouch for.
 *
 * Only the elevators of passages found in the itinerary come with an elevator step.
 * Without one, `route.elevators` is a guess by station (or empty because nothing was
 * found), so it neither counts elevators nor says the route needs none. Only an explicit
 * `elevatorFree` flag confirms that a route needs none.
 */
export function elevatorDependencies(
	route: Pick<Route, "steps" | "elevators" | "elevatorFree">,
): ElevatorDependencies {
	if (route.elevatorFree === true && route.elevators.length === 0) {
		return { verified: true, elevatorIds: [] };
	}
	const stepIds = route.steps.flatMap((step) =>
		step.type === "elevator" && step.elevatorId ? [step.elevatorId] : [],
	);
	if (stepIds.length === 0) return { verified: false };
	const elevatorIds = [...new Set([...stepIds, ...route.elevators])];
	return { verified: true, elevatorIds };
}

/** Whether the route data confirms that it needs no elevator at all. */
export const isElevatorFree = (
	route: Pick<Route, "steps" | "elevators" | "elevatorFree">,
) => {
	const dependencies = elevatorDependencies(route);
	return dependencies.verified && dependencies.elevatorIds.length === 0;
};

/** Ids of the routes with strictly the fewest elevators, among verified routes only. */
export function fewestElevators(
	routes: Pick<Route, "id" | "steps" | "elevators">[],
): Set<string> {
	const verified = routes.flatMap((route) => {
		const dependencies = elevatorDependencies(route);
		return dependencies.verified
			? [{ id: route.id, count: dependencies.elevatorIds.length }]
			: [];
	});
	const counts = verified.map(({ count }) => count);
	if (verified.length < 2 || new Set(counts).size === 1) return new Set();
	const min = Math.min(...counts);
	return new Set(
		verified.filter(({ count }) => count === min).map(({ id }) => id),
	);
}
