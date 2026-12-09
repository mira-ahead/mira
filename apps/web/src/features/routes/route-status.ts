import type { Elevator } from "@/features/elevators/api/get-elevators";
import { ELEVATOR_STATES_WORST_FIRST } from "@/features/elevators/constants";
import type { Route } from "./api/get-routes";
import { elevatorDependencies } from "./dependencies";

type State = Elevator["state"];

/**
 * What a route list can say about a route's elevators.
 *
 * It only has the latest status report of each elevator, not a forecast for the time the
 * traveller passes it. "Working" therefore means "reported working", never "no issue expected".
 */
export type RouteStatus =
	| { kind: "unverified" }
	| { kind: "elevator-free" }
	| { kind: "reported"; state: State; label: string; count: number };

export const NO_ELEVATOR_NEEDED = "No elevator needed";

const REPORTED_LABELS: Record<State, string> = {
	out_of_service: "Reported out of service",
	no_recent_data: "No recent report",
	working: "Reported working",
};

export function routeStatus(
	route: Pick<Route, "steps" | "elevators" | "elevatorFree">,
	elevators: Map<string, Pick<Elevator, "state">>,
): RouteStatus {
	const dependencies = elevatorDependencies(route);
	if (!dependencies.verified) return { kind: "unverified" };
	const { elevatorIds } = dependencies;
	if (elevatorIds.length === 0) return { kind: "elevator-free" };
	const states = elevatorIds.map(
		(id): State => elevators.get(id)?.state ?? "no_recent_data",
	);
	const state =
		ELEVATOR_STATES_WORST_FIRST.find((worst) => states.includes(worst)) ??
		"working";
	return {
		kind: "reported",
		state,
		label: REPORTED_LABELS[state],
		count: elevatorIds.length,
	};
}
