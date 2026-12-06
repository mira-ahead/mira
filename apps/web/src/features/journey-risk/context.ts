import type { SavedJourney } from "@/features/journeys/store";
import { elevatorDependencies } from "../routes/dependencies";

export type RiskContext =
	| { status: "ready"; journey: SavedJourney; elevatorIds: string[] }
	| { status: "missing" }
	| { status: "invalid" }
	| { status: "over" }
	| { status: "unverified" };

type RouteShape = { steps: unknown[]; elevators: string[] };

const isRouteShape = (route: unknown): route is RouteShape =>
	typeof route === "object" &&
	route !== null &&
	"steps" in route &&
	Array.isArray(route.steps) &&
	"elevators" in route &&
	Array.isArray(route.elevators) &&
	route.elevators.every((id) => typeof id === "string");

export function riskContext(
	journey: SavedJourney | undefined,
	now: Date,
): RiskContext {
	if (!journey) return { status: "missing" };
	if (
		!isRouteShape(journey.route) ||
		Number.isNaN(Date.parse(journey.departAt)) ||
		Number.isNaN(Date.parse(journey.arriveAt))
	) {
		return { status: "invalid" };
	}
	if (Date.parse(journey.arriveAt) < now.getTime()) return { status: "over" };
	const dependencies = elevatorDependencies(
		journey.route as Parameters<typeof elevatorDependencies>[0],
	);
	return dependencies.verified
		? { status: "ready", journey, elevatorIds: dependencies.elevatorIds }
		: { status: "unverified" };
}

export const UNAVAILABLE_REASON: Record<
	Exclude<RiskContext["status"], "ready">,
	string
> = {
	missing: "This journey no longer exists on this device.",
	invalid: "This saved journey is damaged, so Mira can't read its elevators.",
	over: "This journey is over. Journey risk only looks ahead.",
	unverified:
		"Mira can't confirm which elevators this journey depends on, so there is nothing reliable to check. Don't assume the route is clear.",
};
