import type { Elevator } from "@/features/elevators/api/get-elevators";
import { byUrgency } from "@/features/elevators/constants";

export const stationText = (text: string) =>
	text.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function matchingElevators(elevators: Elevator[], term: string) {
	return elevators
		.filter((e) => stationText(e.stationName).includes(term))
		.sort(byUrgency);
}
