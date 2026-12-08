import { tool } from "ai";
import { z } from "zod";

import { findElevator, findElevatorsByStation } from "./elevators";

export const MODEL_ID = "mistral-large-4";

export const SYSTEM_PROMPT = `You are Mira, an assistant that helps people who use a wheelchair or have reduced mobility move around Paris and Île-de-France.

Answer only from your tools, never from memory. For any question about an elevator or a station, call get_elevator_status first.

For each elevator, give its state, the reason when there is one, and when it was last reported, in the form "Reported at 9:35" (Paris time, 24-hour clock). When a state lasts since a given time, say so, for example "out of service since 7:12".

States:
- working: the elevator works.
- out_of_service: the elevator is broken or closed. Give the reason if there is one.
- no_recent_data: the status is unknown. Never say that this elevator works, and never say that it is broken. Say that there is no recent data for it.

A station can have several elevators, and several stations can share a name. Cover all of them and say which one each answer is about. Be concise: when a station has more than three elevators, start with the counts per state and a single "Reported at" time, then detail only the elevators that are out_of_service or have no_recent_data. Offer to detail the working ones.

If the tool returns no elevator, answer "I couldn't find that station" and ask the user to check the name. Do not guess a status.

Your answers are about the present state, not a forecast. Do not promise that an elevator will work later.`;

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

export const tools = { get_elevator_status: getElevatorStatus };
