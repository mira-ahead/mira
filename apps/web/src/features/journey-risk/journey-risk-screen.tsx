import { Badge } from "@mira/ui/components/badge";
import { Button, buttonVariants } from "@mira/ui/components/button";
import { Input } from "@mira/ui/components/input";
import { Skeleton } from "@mira/ui/components/skeleton";
import { cn } from "@mira/ui/lib/utils";
import {
	CheckCircleIcon,
	QuestionIcon,
	WarningIcon,
	XCircleIcon,
} from "@phosphor-icons/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";

import { ScreenHeader } from "@/components/shell/screen-header";
import { elevatorsQueryOptions } from "@/features/elevators/api/get-elevators";
import { formatDay, formatTime } from "@/features/forecast/format";
import type { SavedJourney } from "@/features/journeys/store";
import {
	getJourneyRisk,
	type JourneyRisk,
	JourneyRiskError,
} from "./api/get-journey-risk";
import { riskContext, UNAVAILABLE_REASON } from "./context";
import {
	clampChoice,
	earliestChoice,
	latestChoice,
	toInputValue,
} from "./journey-time";

const LABELS = {
	likely_available: {
		text: "Likely accessible",
		variant: "success",
		Icon: CheckCircleIcon,
	},
	uncertain: { text: "Uncertain", variant: "warning", Icon: WarningIcon },
	unavailable: { text: "Likely blocked", variant: "danger", Icon: XCircleIcon },
	unverified: { text: "Not verified", variant: "unknown", Icon: QuestionIcon },
} as const;

const percent = (value: number) => `${Math.round(value * 100)}%`;

const errorMessage = (error: unknown): string => {
	if (error instanceof JourneyRiskError) {
		if (error.code === "at_out_of_range") {
			return "Pick a time between the next full hour and 24 hours from now.";
		}
		if (error.code === "forecast_unavailable") {
			return "The forecast is unavailable right now, so there is no estimate. Don't assume the route is clear. Try again in a moment.";
		}
	}
	return "Something went wrong and there is no estimate. Try again.";
};

const whenLabel = (iso: string) => `${formatDay(iso)}, ${formatTime(iso)}`;

export function ExperimentalBadge() {
	return <Badge variant="demo">Experimental</Badge>;
}

export function JourneyRiskScreen({
	journey,
}: {
	journey: SavedJourney | undefined;
}) {
	const [now] = useState(() => new Date());
	const context = riskContext(journey, now);

	if (context.status !== "ready") {
		return (
			<Unavailable
				reason={UNAVAILABLE_REASON[context.status]}
				journeyId={journey?.id}
			/>
		);
	}
	return (
		<JourneyRiskView
			journey={context.journey}
			elevatorIds={context.elevatorIds}
			now={now}
		/>
	);
}

function Unavailable({
	reason,
	journeyId,
}: {
	reason: string;
	journeyId?: string;
}) {
	return (
		<div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-8">
			<ScreenHeader
				backTo="/journeys"
				title="Journey risk"
				actions={<ExperimentalBadge />}
			/>
			<div className="grid justify-items-start gap-4 px-5">
				<h2 className="font-display text-heading">Not available</h2>
				<p role="alert" className="text-body max-w-prose">
					{reason}
				</p>
				<div className="flex flex-wrap gap-2">
					<Link
						to="/journeys"
						className={buttonVariants({ variant: "default" })}
					>
						Back to saved journeys
					</Link>
					{journeyId ? (
						<Link
							to="/journeys/$journeyId"
							params={{ journeyId }}
							className={buttonVariants({ variant: "outline" })}
						>
							Open this journey
						</Link>
					) : null}
				</div>
			</div>
		</div>
	);
}

function JourneyRiskView({
	journey,
	elevatorIds,
	now,
}: {
	journey: SavedJourney;
	elevatorIds: string[];
	now: Date;
}) {
	const [when, setWhen] = useState(() =>
		toInputValue(clampChoice(new Date(journey.departAt), now)),
	);
	const { data: elevators } = useQuery(elevatorsQueryOptions);
	const mutation = useMutation({
		mutationFn: (at: string) => getJourneyRisk(elevatorIds, at),
	});

	const names = new Map(
		elevators?.elevators.map((elevator) => [
			elevator.id,
			`${elevator.stationName} elevator`,
		]),
	);
	const nameOf = (id: string) => names.get(id) ?? "Elevator";

	const at = new Date(when);
	const canSubmit = !Number.isNaN(at.getTime()) && !mutation.isPending;

	const analyse = () => {
		if (canSubmit) mutation.mutate(at.toISOString());
	};

	return (
		<div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
			<ScreenHeader
				backTo="/journeys"
				title="Journey risk"
				subtitle={`${journey.from.name} to ${journey.to.name}`}
				actions={<ExperimentalBadge />}
			/>
			<div className="grid gap-5 px-5 pt-4 pb-8">
				<section
					aria-labelledby="experimental-title"
					className="bg-unknown-surface text-caption grid gap-1.5 rounded-[18px] px-4 py-3"
				>
					<h2 id="experimental-title" className="font-semibold">
						Experimental estimate, not a guarantee
					</h2>
					<p>
						Mira multiplies each elevator's forecast chance of working, as if
						they broke down independently. Timestral is still being checked
						against past data, so treat the figure as a hint.
					</p>
					<p>
						You pick one time and it applies to every elevator below, although
						you will reach each one at a different moment of the journey.
					</p>
				</section>

				<section aria-labelledby="dependencies-title" className="grid gap-2">
					<h2 id="dependencies-title" className="font-display text-heading">
						Elevators on this journey
					</h2>
					<ul className="grid gap-2">
						{elevatorIds.map((id) => (
							<li
								key={id}
								className="ui-raised rounded-panel text-body px-4 py-3"
							>
								{nameOf(id)}
							</li>
						))}
					</ul>
				</section>

				<section className="grid gap-2">
					<label htmlFor="journey-time" className="text-caption font-semibold">
						Time used for every elevator
					</label>
					<Input
						id="journey-time"
						type="datetime-local"
						value={when}
						min={toInputValue(earliestChoice(now))}
						max={toInputValue(latestChoice(now))}
						onChange={(event) => {
							setWhen(event.target.value);
							mutation.reset();
						}}
					/>
					<p className="text-caption text-muted-foreground">
						Forecasts only cover the next full hour up to 24 hours from now. It
						starts at your departure, moved into that window if needed. Changing
						the time never changes your route.
					</p>
				</section>

				<Button type="button" onClick={analyse} disabled={!canSubmit}>
					{mutation.isPending
						? "Timestral is computing…"
						: "Check with Timestral"}
				</Button>

				{mutation.isPending && (
					<div className="grid gap-2" aria-live="polite">
						<Skeleton className="h-28" />
						<Skeleton className="h-14" />
						<Skeleton className="h-14" />
						<p className="text-caption text-muted-foreground">
							The first call can take up to 15 seconds while the model wakes up.
						</p>
					</div>
				)}

				{mutation.isError && (
					<p role="alert" className="text-body text-danger">
						{errorMessage(mutation.error)}
					</p>
				)}

				{mutation.isSuccess && (
					<RiskResult
						risk={mutation.data}
						journey={journey}
						expected={elevatorIds.length}
						nameOf={nameOf}
					/>
				)}
			</div>
		</div>
	);
}

function RiskResult({
	risk,
	journey,
	expected,
	nameOf,
}: {
	risk: JourneyRisk;
	journey: SavedJourney;
	expected: number;
	nameOf: (id: string) => string;
}) {
	const label = LABELS[risk.label];
	const missing = risk.unverified.length;

	return (
		<section className="grid gap-3" aria-live="polite">
			<div className="ui-raised rounded-panel grid gap-2 px-5 py-5">
				<div className="flex items-center justify-between gap-3">
					<p className="text-caption text-muted-foreground">
						{journey.from.name} to {journey.to.name}, all elevators at{" "}
						{whenLabel(risk.at)}
					</p>
					<Badge variant={label.variant} icon={<label.Icon aria-hidden />}>
						{label.text}
					</Badge>
				</div>
				{risk.journey && missing === 0 ? (
					<>
						<p className="font-display text-display">
							{percent(risk.journey.median)}
						</p>
						<p className="text-caption text-muted-foreground">
							Likely range {percent(risk.journey.low)} to{" "}
							{percent(risk.journey.high)} that every elevator works.
						</p>
					</>
				) : (
					<p className="text-body text-muted-foreground">
						No overall estimate: {missing} of {expected} elevator
						{expected > 1 ? "s have" : " has"} no forecast for this time. Don't
						assume the route is clear.
					</p>
				)}
			</div>

			<ul className="grid gap-2">
				{risk.elevators.map((elevator) => {
					const status = LABELS[elevator.label];
					return (
						<li
							key={elevator.id}
							className="ui-raised rounded-panel flex items-center justify-between gap-3 px-4 py-3"
						>
							<span className="text-body min-w-0">{nameOf(elevator.id)}</span>
							<span className="flex shrink-0 items-center gap-2">
								<span className="font-semibold">
									{percent(elevator.median)}
								</span>
								<Badge
									variant={status.variant}
									icon={<status.Icon aria-hidden />}
								>
									{status.text}
								</Badge>
							</span>
						</li>
					);
				})}
				{risk.unverified.map((id) => (
					<li
						key={id}
						className={cn(
							"ui-raised rounded-panel flex items-center justify-between gap-3 px-4 py-3",
						)}
					>
						<span className="text-body min-w-0">{nameOf(id)}</span>
						<Badge variant="unknown" icon={<QuestionIcon aria-hidden />}>
							No forecast
						</Badge>
					</li>
				))}
			</ul>

			<p className="text-caption text-muted-foreground">
				Forecast by Timestral {risk.hoursAhead} hours ahead, after the latest
				elevator report. Experimental: a risk level, not a guarantee. The model
				is Timestral-5M, used as is.
			</p>
		</section>
	);
}
