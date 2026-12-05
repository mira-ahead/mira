import type { Elevator } from "./api/get-elevators";

export type ElevatorState = Elevator["state"];

// Ordered from worst to best: a station takes the worst state of its elevators.
export const ELEVATOR_STATES = {
	out_of_service: { label: "Out of service", text: "text-danger" },
	no_recent_data: { label: "No recent data", text: "text-unknown" },
	working: { label: "Working", text: "text-success" },
} as const satisfies Record<ElevatorState, unknown>;

export const ELEVATOR_STATES_WORST_FIRST = Object.keys(
	ELEVATOR_STATES,
) as ElevatorState[];

export const byUrgency = (
	a: { state: ElevatorState },
	b: { state: ElevatorState },
) =>
	ELEVATOR_STATES_WORST_FIRST.indexOf(a.state) -
	ELEVATOR_STATES_WORST_FIRST.indexOf(b.state);
