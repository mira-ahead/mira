import { elevatorStops, routeLines, routeName } from "../journeys/alert-rule";
import type { SavedJourney } from "../journeys/store";
import { elevatorDependencies } from "../routes/dependencies";

// Mirrors the contract of POST /ai (apps/server/src/agent/journey-context.ts).
const MAX_TEXT = 200;
const MAX_ELEVATORS = 20;

type Decision =
	| { decision: "planned" }
	| { decision: "kept" }
	| { decision: "switched"; previousLabel: string };

export type JourneyContext = {
	origin: string;
	destination: string;
	originId?: string;
	destinationId?: string;
	departAt: string;
	arriveAt: string;
	preferences: { stepFree: boolean };
	route: Decision & {
		label: string;
		elevators:
			| { verification: "verified"; ids: string[] }
			| { verification: "unverified" };
	};
};

export type JourneyDecisionState = {
	/** Label of the route the user switched away from, when the journey is a switch. */
	previousLabel?: string;
	/** The user kept the plan after Mira flagged a risk on it. */
	kept: boolean;
};

export type JourneyAttachment =
	| {
			status: "attached";
			context: JourneyContext;
			chip: { title: string; routeLabel: string; unverified: boolean };
	  }
	| { status: "unavailable" };

const text = (value: unknown): string | null => {
	if (typeof value !== "string") return null;
	const trimmed = value.trim();
	return trimmed && trimmed.length <= MAX_TEXT ? trimmed : null;
};

const isIsoWithOffset = (value: unknown): value is string =>
	typeof value === "string" &&
	/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.test(
		value,
	) &&
	!Number.isNaN(Date.parse(value));

const isStepShape = (step: unknown) =>
	typeof step === "object" &&
	step !== null &&
	"type" in step &&
	typeof step.type === "string" &&
	["line", "elevatorId", "at"].every((key) => {
		const value = (step as Record<string, unknown>)[key];
		return value === undefined || typeof value === "string";
	});

const isRouteShape = (
	route: unknown,
): route is Parameters<typeof routeName>[0] =>
	typeof route === "object" &&
	route !== null &&
	"steps" in route &&
	Array.isArray(route.steps) &&
	route.steps.every(isStepShape) &&
	"elevators" in route &&
	Array.isArray(route.elevators) &&
	route.elevators.every((id) => typeof id === "string");

/**
 * The context to send for a saved journey, read from the journey as it is now.
 * Never throws and never guesses: a journey that cannot be read is "unavailable".
 */
export function buildJourneyAttachment(
	journey: SavedJourney | undefined,
	state: JourneyDecisionState,
): JourneyAttachment {
	if (!journey || !isRouteShape(journey.route))
		return { status: "unavailable" };
	const origin = text(journey.from?.name);
	const destination = text(journey.to?.name);
	if (
		!origin ||
		!destination ||
		!isIsoWithOffset(journey.departAt) ||
		!isIsoWithOffset(journey.arriveAt) ||
		Date.parse(journey.arriveAt) < Date.parse(journey.departAt)
	) {
		return { status: "unavailable" };
	}

	const routeLabel =
		(routeLines(journey.route).length > 0 && text(routeName(journey.route))) ||
		"Planned route";
	const dependencies = elevatorDependencies(journey.route);
	const ids =
		dependencies.verified &&
		dependencies.elevatorIds.length <= MAX_ELEVATORS &&
		dependencies.elevatorIds.every((id) => text(id) !== null)
			? dependencies.elevatorIds
			: null;

	const passages = ids
		? elevatorStops(journey.route).flatMap(({ id, at }) =>
				ids.includes(id) && isIsoWithOffset(at) ? [{ id, at }] : [],
			)
		: [];
	const routeId = text(journey.route.id);
	const originId = text(journey.from?.id);
	const destinationId = text(journey.to?.id);

	const previousLabel = text(state.previousLabel);
	// A switch saves a new journey, so a keep on this journey came after the switch.
	const decision: Decision = state.kept
		? { decision: "kept" }
		: previousLabel
			? { decision: "switched", previousLabel }
			: { decision: "planned" };

	return {
		status: "attached",
		context: {
			origin,
			destination,
			...(originId ? { originId } : {}),
			...(destinationId ? { destinationId } : {}),
			departAt: journey.departAt,
			arriveAt: journey.arriveAt,
			preferences: { stepFree: true },
			route: {
				...decision,
				...(routeId ? { id: routeId } : {}),
				label: routeLabel,
				elevators: ids
					? {
							verification: "verified",
							ids,
							...(passages.length > 0 ? { passages } : {}),
						}
					: { verification: "unverified" },
			},
		},
		chip: {
			title: `${origin} → ${destination}`,
			routeLabel,
			unverified: ids === null,
		},
	};
}
