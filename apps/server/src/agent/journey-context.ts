import { z } from "zod";

import { type Elevator, findElevatorsByIds } from "../elevators/elevators";

const MAX_ELEVATORS = 20;

const text = z.string().trim().min(1).max(200);
const timestamp = z.iso.datetime({ offset: true });

const baseRoute = z.object({
	id: text.optional(),
	label: text,
	elevators: z.discriminatedUnion("verification", [
		z.object({
			verification: z.literal("verified"),
			ids: z.array(text).max(MAX_ELEVATORS),
			passages: z
				.array(z.object({ id: text, at: timestamp }))
				.max(MAX_ELEVATORS)
				.optional(),
		}),
		z.object({ verification: z.literal("unverified") }),
	]),
});

const route = z.discriminatedUnion("decision", [
	baseRoute.extend({ decision: z.literal("planned") }),
	baseRoute.extend({ decision: z.literal("kept") }),
	baseRoute.extend({
		decision: z.literal("switched"),
		previousLabel: text,
	}),
]);

export const journeyContextSchema = z
	.object({
		origin: text,
		destination: text,
		originId: text.optional(),
		destinationId: text.optional(),
		departAt: timestamp,
		arriveAt: timestamp,
		preferences: z.object({ stepFree: z.boolean() }),
		route,
	})
	.refine((value) => Date.parse(value.arriveAt) >= Date.parse(value.departAt));

export type JourneyContext = z.infer<typeof journeyContextSchema>;

export type ResolvedJourney = {
	context: JourneyContext;
	elevators: Elevator[];
};

export type JourneyResolution =
	| { ok: true; journey: ResolvedJourney }
	| { ok: false };

export const resolveJourneyContext = async (
	raw: unknown,
	now: Date,
): Promise<JourneyResolution> => {
	const parsed = journeyContextSchema.safeParse(raw);
	if (!parsed.success) return { ok: false };
	const context = parsed.data;

	const { elevators: dependencies } = context.route;
	if (dependencies.verification === "unverified" || !dependencies.ids.length) {
		return { ok: true, journey: { context, elevators: [] } };
	}

	const byId = new Map(
		(await findElevatorsByIds(dependencies.ids, now)).map((elevator) => [
			elevator.id,
			elevator,
		]),
	);
	const elevators: Elevator[] = [];
	for (const id of new Set(dependencies.ids)) {
		const elevator = byId.get(id);
		if (!elevator) return { ok: false };
		elevators.push(elevator);
	}
	return { ok: true, journey: { context, elevators } };
};

export const journeyTraceMetadata = (
	journey: ResolvedJourney | undefined,
): Record<string, string> => {
	if (!journey) return { journeyContext: "none" };
	const { decision, elevators } = journey.context.route;
	return {
		journeyContext: "attached",
		journeyDecision: decision,
		journeyVerification: elevators.verification,
		journeyDependencyCount: String(journey.elevators.length),
	};
};
