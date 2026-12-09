import { z } from "zod";

import type { Elevator } from "../../elevators/elevators";
import type { ForecastLabel } from "../../forecasts/forecasts";
import type { Route, TimeQuery } from "../../transit/transit";
import type { PlanState, UncertaintyReason } from "./evidence";

export const MAX_SEARCHES = 3;
export const MAX_SHIFT_MINUTES = 30;
export const MAX_OPTIONS = 3;

export const strategySchema = z.object({
	searches: z
		.array(
			z.object({
				anchor: z.enum(["arrive_by", "depart_at"]),
				shiftMinutes: z.number().int().min(0).max(MAX_SHIFT_MINUTES),
			}),
		)
		.min(1)
		.max(MAX_SEARCHES),
});

export type Strategy = z.infer<typeof strategySchema>;

export const DEFAULT_STRATEGY: Strategy = {
	searches: [{ anchor: "arrive_by", shiftMinutes: 0 }],
};

export const verdictSchema = z.object({
	chosenId: z.string().nullable(),
	reason: z.enum([
		"clear_gain",
		"trade_off_too_large",
		"evidence_insufficient",
	]),
});

export type Verdict = z.infer<typeof verdictSchema>;

export type RouteAgentInput = {
	planState: PlanState;
	riskyCount: number;
	minutesUntilDeparture: number;
	journeyMinutes: number;
};

export type OptionSummary = {
	id: string;
	label: string;
	departShiftMinutes: number;
	arriveShiftMinutes: number;
	durationMinutes: number;
	riskyElevators: number;
	elevators: number;
	weakElevators: number;
	avoidsAtRiskElevators: number;
};

export type CriticInput = {
	plan: {
		state: PlanState;
		riskyElevators: number;
		weakElevators: number;
		reasons: UncertaintyReason[];
	};
	options: OptionSummary[];
};

export type ForecastReading = {
	label: ForecastLabel;
	median: number;
	madeAt: string;
};

export type ReviewDeps = {
	readElevators: (ids: string[], now: Date) => Promise<Elevator[]>;
	readForecasts: (
		stops: { id: string; at: string }[],
		now: Date,
	) => Promise<Map<string, ForecastReading>>;
	findRoutes: (
		originId: string,
		destinationId: string,
		time: TimeQuery,
	) => Promise<Route[]>;
	routeAgent: (input: RouteAgentInput) => Promise<Strategy>;
	critic: (input: CriticInput) => Promise<Verdict>;
};

export type ElevatorSummary = {
	id: string;
	station: string | null;
	passageAt: string | null;
	passageAtParis: string | null;
	state: Elevator["state"] | null;
	reportedAt: string | null;
	reportedAtParis: string | null;
	forecast: ForecastLabel | null;
	forecastMadeAt: string | null;
	atRisk: boolean;
	issues: UncertaintyReason[];
};

export type AlternativeSummary = OptionSummary & {
	departAt: string;
	arriveAt: string;
	departAtParis: string;
	arriveAtParis: string;
	avoids: string[];
	elevatorSummaries: ElevatorSummary[];
};

export type ReviewOutcome = "keep" | "review_alternative" | "uncertain";

export type ReviewResult = {
	outcome: ReviewOutcome;
	nextAction: "keep_current_plan" | "open_comparison" | "check_before_leaving";
	plan: {
		state: PlanState;
		elevators: ElevatorSummary[];
	};
	alternative?: AlternativeSummary;
	uncertainty: UncertaintyReason[];
	steps: { routeAgent: boolean; critic: boolean };
};
