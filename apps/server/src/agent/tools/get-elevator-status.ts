import { tool } from "ai";
import { z } from "zod";

import {
	findElevator,
	findElevatorsByStation,
} from "../../elevators/elevators";

export const getElevatorStatus = tool({
	description:
		"Get the latest status of the elevators of a station, or of one elevator. Use `station` with a station name, or `elevatorId` when you already have an id. Returns the elevators with their state (working, out_of_service, no_recent_data), the reason, since when, and when they were last reported. An empty list means no elevator was found.",
	inputSchema: z.object({
		station: z
			.string()
			.optional()
			.describe("Station name, for example 'Gare de Lyon'."),
		elevatorId: z.string().optional().describe("Elevator id."),
	}),
	execute: async ({ station, elevatorId }) => {
		const now = new Date();
		if (elevatorId) {
			const elevator = await findElevator(elevatorId, now);
			return { elevators: elevator ? [elevator] : [] };
		}
		if (station) {
			return { elevators: await findElevatorsByStation(station, now) };
		}
		return { error: "station_or_elevator_id_required" };
	},
});
