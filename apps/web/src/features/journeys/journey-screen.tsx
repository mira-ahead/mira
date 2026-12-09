import { buttonVariants } from "@mira/ui/components/button";
import { cn } from "@mira/ui/lib/utils";
import { CaretRightIcon, WheelchairIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { InferResponseType } from "hono/client";

import { Disclosure } from "@/components/disclosure";
import { ScreenHeader } from "@/components/shell/screen-header";
import { RideBadge, useLine } from "@/components/transit/ride-badge";
import { StatusGlyph } from "@/components/transit/status-glyph";
import {
	type Elevator,
	elevatorsQueryOptions,
} from "@/features/elevators/api/get-elevators";
import { ELEVATOR_STATES } from "@/features/elevators/constants";
import { forecastQueryOptions } from "@/features/forecast/api/get-forecast";
import { ForecastGlyph, LABELS } from "@/features/forecast/forecast-screen";
import {
	daysFromToday,
	formatDay,
	formatPercent,
	formatTime,
} from "@/features/forecast/format";
import { ExperimentalBadge } from "@/features/journey-risk/journey-risk-screen";
import {
	elevatorDependencies,
	isElevatorFree,
} from "@/features/routes/dependencies";
import { NO_ELEVATOR_NEEDED } from "@/features/routes/route-status";
import type { api } from "@/lib/api-client";

import { routeName } from "./alert-rule";
import { WatchHeadline } from "./journey-status";
import { type SavedJourney, useJourneys } from "./store";
import { useJourneyWatch } from "./watch";
import { watchLog } from "./watch-log";
import { WatchFreshness } from "./watch-status";

type Route = InferResponseType<
	(typeof api.routes)["$get"],
	200
>["routes"][number];
type Step = Route["steps"][number];
const minutesBetween = (a: string, b: string) =>
	Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 60_000));

function dayLabel(iso: string) {
	const days = daysFromToday(iso);
	if (days === 0) return "Today";
	if (days === 1) return "Tomorrow";
	if (days === -1) return "Yesterday";
	return formatDay(iso);
}

export function JourneyScreen({ journeyId }: { journeyId: string }) {
	const journey = useJourneys().find((j) => j.id === journeyId);

	if (!journey) {
		return (
			<div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-8">
				<ScreenHeader backTo="/journeys" title="Journey not found" />
				<div className="grid justify-items-start gap-4 px-5">
					<p className="text-caption text-muted-foreground">
						This journey no longer exists on this device.
					</p>
					<Link
						to="/journeys"
						className={buttonVariants({ variant: "outline" })}
					>
						Back to Journeys
					</Link>
				</div>
			</div>
		);
	}
	return <JourneyDetails journey={journey} />;
}

function useRouteElevators(route: Route) {
	const { data } = useQuery(elevatorsQueryOptions);
	const byId = new Map(data?.elevators.map((e) => [e.id, e]));
	// The elevators the user passes, not the station's spares in route.elevators.
	const elevatorIds = route.steps.flatMap((s) =>
		s.type === "elevator" && s.elevatorId ? [s.elevatorId] : [],
	);
	const elevators = elevatorIds.flatMap((id) => byId.get(id) ?? []);
	return { byId, elevatorIds, elevators };
}

type Itinerary = Pick<
	SavedJourney,
	"from" | "to" | "departAt" | "arriveAt" | "route"
>;

export function JourneyItinerary({ journey }: { journey: Itinerary }) {
	return (
		<>
			<JourneySummary journey={journey} />
			<JourneyTimeline journey={journey} />
		</>
	);
}

export function JourneySummary({ journey }: { journey: Itinerary }) {
	const route = journey.route as Route;
	const { elevatorIds } = useRouteElevators(route);
	const dependencies = elevatorDependencies(route);
	const duration = minutesBetween(journey.departAt, journey.arriveAt);
	const rides = route.steps.flatMap((step) =>
		step.type === "ride" && step.line ? [step] : [],
	);

	return (
		<section aria-label="Journey summary" className="px-5">
			<div className="grid grid-cols-2 gap-4">
				<Time label="Leave" iso={journey.departAt} place={journey.from.name} />
				<Time
					label="Arrive"
					iso={journey.arriveAt}
					place={journey.to.name}
					end
				/>
			</div>
			<div className="text-caption text-muted-foreground mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5">
				{rides.length > 0 && (
					<ul aria-label="Lines" className="flex gap-1">
						{rides.map((ride, i) => (
							<li key={`${ride.line}-${i}`}>
								<RideBadge code={ride.line ?? ""} mode={ride.mode} size="md" />
							</li>
						))}
					</ul>
				)}
				<span>{duration} min</span>
				<span className="text-success inline-flex items-center gap-1 font-semibold">
					<WheelchairIcon aria-hidden weight="bold" className="size-4" />
					Step-free
				</span>
				<span>
					{!dependencies.verified
						? "elevators not verified"
						: elevatorIds.length
							? `${elevatorIds.length} elevator${elevatorIds.length > 1 ? "s" : ""}`
							: NO_ELEVATOR_NEEDED}
				</span>
			</div>
		</section>
	);
}

function JourneyTimeline({ journey }: { journey: Itinerary }) {
	const route = journey.route as Route;
	const { byId } = useRouteElevators(route);

	return (
		<section aria-labelledby="journey-title">
			<h2
				id="journey-title"
				className="font-display px-5 pt-9 text-[1.1875rem]"
			>
				Your journey
			</h2>
			<p className="text-caption text-muted-foreground px-5 pt-1 pb-4">
				Elevator estimates are for the moment you reach each one, not for now.
			</p>
			<ol className="pr-5 pl-1">
				<Stop
					time={journey.departAt}
					title={journey.from.name}
					note="Start"
					kind="start"
				/>
				{route.steps.map((step, i) => (
					<StepRows
						key={i}
						step={step}
						next={route.steps[i + 1]?.at ?? journey.arriveAt}
						elevator={step.elevatorId ? byId.get(step.elevatorId) : undefined}
					/>
				))}
				<Stop
					time={journey.arriveAt}
					title={journey.to.name}
					note="Arrive"
					kind="end"
				/>
			</ol>
		</section>
	);
}

function JourneyDetails({ journey }: { journey: SavedJourney }) {
	const { elevators } = useRouteElevators(journey.route as Route);

	return (
		<div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-8">
			<ScreenHeader
				backTo="/journeys"
				title={journey.to.name}
				subtitle={dayLabel(journey.departAt)}
			/>

			<JourneySummary journey={journey} />

			<WatchHeadline journey={journey} />

			<WatchFreshness journey={journey} />

			<div className="mt-6 px-5">
				<Link
					to="/ask"
					search={{ journey: journey.id, review: true }}
					className={cn(buttonVariants({ size: "lg" }), "mb-2 w-full")}
				>
					Check this journey
				</Link>
				<p className="text-caption text-muted-foreground text-center">
					Mira tells you whether to keep it or take another route.
				</p>
			</div>

			<JourneyTimeline journey={journey} />

			<div className="mt-9 px-5">
				<OtherRoutes journey={journey} />
				<WatchLog journey={journey} elevators={elevators} />
				<JourneyRiskEntry journeyId={journey.id} />
			</div>
		</div>
	);
}

function OtherRoutes({ journey }: { journey: SavedJourney }) {
	const { data, isPending, isError } = useJourneyWatch(journey);
	const watch = data?.watch;
	const better = watch?.better;

	let summary: string;
	let body: React.ReactNode;
	if (better) {
		summary = `${routeName(better.route)} avoids the at-risk elevator`;
		body = (
			<div className="grid justify-items-start gap-3">
				<p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
					<span className="flex gap-1">
						{better.route.steps.flatMap((step, i) =>
							step.type === "ride" && step.line ? (
								<RideBadge
									key={`${step.line}-${i}`}
									code={step.line}
									mode={step.mode}
								/>
							) : (
								[]
							),
						)}
					</span>
					{routeName(better.route)}
				</p>
				<p className="text-caption text-muted-foreground tabular">
					{formatTime(better.route.departAt)} to{" "}
					{formatTime(better.route.arriveAt)}, step-free
				</p>
				<Link
					to="/journeys/$journeyId/recommendation"
					params={{ journeyId: journey.id }}
					className={buttonVariants({ variant: "outline" })}
				>
					Compare with my route
				</Link>
			</div>
		);
	} else if (watch) {
		summary = "None avoids the at-risk elevator yet";
		body = (
			<p className="text-caption text-muted-foreground">
				No other step-free route avoids the{" "}
				{watch.risk?.elevator?.stationName ?? journey.from.name} elevator yet.
			</p>
		);
	} else if (data === null) {
		summary = "This journey is over";
		body = (
			<p className="text-caption text-muted-foreground">
				Mira no longer watches this journey, so it looks for no other route.
			</p>
		);
	} else if (isPending) {
		summary = "Checking";
		body = (
			<p className="text-caption text-muted-foreground">
				Checking your elevators…
			</p>
		);
	} else if (isError) {
		summary = "Could not check";
		body = (
			<p className="text-caption text-muted-foreground">
				Mira couldn't check your elevators, so it can't look for other routes.
			</p>
		);
	} else if (data?.verification === "unverified") {
		summary = "Can't tell yet";
		body = (
			<p className="text-caption text-muted-foreground">
				Mira can't verify the elevators on this route, so it can't tell whether
				another route would be better.
			</p>
		);
	} else {
		summary = "Not needed right now";
		body = (
			<p className="text-caption text-muted-foreground">
				{data?.verification === "elevator-free"
					? "This route needs no elevator, so Mira is not looking for another route."
					: "Your elevators look fine, so Mira is not looking for another route."}
			</p>
		);
	}

	return (
		<Disclosure title="Other step-free routes" summary={summary}>
			<div className="px-4">{body}</div>
		</Disclosure>
	);
}

function JourneyRiskEntry({ journeyId }: { journeyId: string }) {
	return (
		<Disclosure
			title={
				<span className="flex items-center gap-2">
					Journey risk
					<ExperimentalBadge />
				</span>
			}
			summary="Estimate for a time you choose"
		>
			<div className="grid justify-items-start gap-3 px-4">
				<p className="text-caption text-muted-foreground">
					An experimental estimate that every elevator on this journey works at
					one time you choose. It is not a guarantee and it never changes your
					route.
				</p>
				<Link
					to="/journeys/$journeyId/risk"
					params={{ journeyId }}
					className={buttonVariants({ variant: "outline" })}
				>
					Open journey risk
				</Link>
			</div>
		</Disclosure>
	);
}

function Time({
	label,
	iso,
	place,
	end,
}: {
	label: string;
	iso: string;
	place: string;
	end?: boolean;
}) {
	return (
		<div className={cn("min-w-0", end && "text-right")}>
			<p className="text-caption text-muted-foreground">{label}</p>
			<p className="tabular text-[2.5rem] leading-none font-semibold tracking-[-0.035em]">
				<span aria-hidden>{formatTime(iso).replace(/ (AM|PM)$/, "")}</span>
				<span className="sr-only">{formatTime(iso)}</span>
			</p>
			<p
				className={cn(
					"mt-2 truncate text-[15px]",
					end ? "font-medium" : "text-muted-foreground",
				)}
			>
				{place}
			</p>
		</div>
	);
}

// The ride only has the line code: take its colors from an elevator on the route that serves it.
function Stop({
	time,
	title,
	note,
	kind,
}: {
	time: string;
	title: string;
	note?: string;
	kind: "start" | "stop" | "end";
}) {
	return (
		<li className="grid grid-cols-[4.25rem_1.5rem_1fr] items-start">
			<span className="tabular pt-px text-right text-[15px] font-semibold">
				{formatTime(time)}
			</span>
			<span className="flex justify-center pt-1" aria-hidden>
				<span
					className={cn(
						"border-foreground bg-surface rounded-full",
						kind === "end"
							? "border-brand size-3.5 border-4"
							: kind === "start"
								? "size-3.5 border-4"
								: "size-3 border-[3px]",
					)}
				/>
			</span>
			<span className="pb-1">
				<span className="block text-[15px] leading-5 font-semibold">
					{title}
				</span>
				{note && (
					<span className="text-caption text-muted-foreground block">
						{note}
					</span>
				)}
			</span>
		</li>
	);
}

function Segment({
	time,
	railColor,
	children,
}: {
	time?: string;
	railColor?: string;
	children: React.ReactNode;
}) {
	return (
		<li className="grid grid-cols-[4.25rem_1.5rem_1fr]">
			<span className="tabular text-caption text-muted-foreground pt-1.5 text-right">
				{time && formatTime(time)}
			</span>
			<span className="flex justify-center" aria-hidden>
				{railColor ? (
					<span
						className="my-1 w-1.5 rounded-full"
						style={{ backgroundColor: railColor }}
					/>
				) : (
					<span className="border-muted-foreground/60 my-1 border-l-[2.5px] border-dotted" />
				)}
			</span>
			<div className="min-w-0 py-1.5">{children}</div>
		</li>
	);
}

function RideSegment({ step, next }: { step: Step; next: string }) {
	const line = useLine(step.line, step.mode);
	return (
		<Segment railColor={line?.color ?? "var(--track)"}>
			<div className="ui-card my-1 rounded-[16px] px-3.5 py-3">
				<p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
					{step.line && (
						<RideBadge code={step.line} mode={step.mode} size="md" />
					)}
					to {step.to}
				</p>
				<p className="text-caption text-muted-foreground tabular mt-1">
					{minutesBetween(step.at, next)} min
				</p>
			</div>
		</Segment>
	);
}

function StepRows({
	step,
	next,
	elevator,
}: {
	step: Step;
	next: string;
	elevator?: Elevator;
}) {
	if (step.type === "walk") {
		return (
			<Segment time={step.at}>
				<p className="text-caption text-muted-foreground">
					{minutesBetween(step.at, next)} min step-free walk from {step.from} to{" "}
					{step.to}
				</p>
			</Segment>
		);
	}
	if (step.type === "elevator" && step.elevatorId) {
		return (
			<Segment time={step.at}>
				<ElevatorCard
					elevatorId={step.elevatorId}
					at={step.at}
					elevator={elevator}
				/>
			</Segment>
		);
	}
	if (step.type === "ride") {
		return (
			<>
				<Stop time={step.at} title={step.from} note="Board" kind="stop" />
				<RideSegment step={step} next={next} />
				<Stop time={next} title={step.to} note="Get off" kind="stop" />
			</>
		);
	}
	return null;
}

function reportedWhen(iso: string) {
	const days = daysFromToday(iso);
	const day = days === 0 ? "today" : days === -1 ? "yesterday" : formatDay(iso);
	return `${day} ${formatTime(iso)}`;
}

function ElevatorCard({
	elevatorId,
	at,
	elevator,
}: {
	elevatorId: string;
	at: string;
	elevator?: Elevator;
}) {
	const { data: forecast, isPending } = useQuery(
		forecastQueryOptions(elevatorId, at),
	);
	const ready = forecast && !("error" in forecast) ? forecast : undefined;

	return (
		<Link
			to="/forecast/$elevatorId"
			params={{ elevatorId }}
			search={{ at }}
			className="pressable ui-card flex items-center gap-3 rounded-[18px] px-4 py-3 hover:bg-white"
		>
			<span className="min-w-0 flex-1">
				<span className="block text-[15px] font-semibold">
					{elevator?.stationName ?? "Station"} elevator
				</span>
				<span
					className={cn(
						"text-caption mt-0.5 flex items-center gap-1.5",
						ready ? "font-semibold" : "text-muted-foreground",
					)}
				>
					{ready ? (
						<>
							<span className={LABELS[ready.label].tone}>
								<ForecastGlyph label={ready.label} median={ready.median} />
							</span>
							{LABELS[ready.label].label} · {formatPercent(ready.median)} at{" "}
							{formatTime(at)}
						</>
					) : isPending ? (
						"Loading the forecast…"
					) : (
						`Forecast unavailable for ${formatTime(at)}`
					)}
				</span>
				{elevator && (
					<span className="text-caption text-muted-foreground mt-0.5 flex items-center gap-1.5">
						<StatusGlyph state={elevator.state} size={16} />
						{ELEVATOR_STATES[elevator.state].label} · reported{" "}
						{reportedWhen(elevator.reportedAt)}
					</span>
				)}
			</span>
			<CaretRightIcon
				aria-hidden
				className="text-muted-foreground size-4 shrink-0"
			/>
		</Link>
	);
}

function WatchLog({
	journey,
	elevators,
}: {
	journey: SavedJourney;
	elevators: Elevator[];
}) {
	const log = watchLog(
		journey,
		elevators,
		new Date(),
		isElevatorFree(journey.route as Route),
	);
	const checks = log.filter((entry) => entry.kind === "check").length;
	return (
		<Disclosure
			title="Mira's watch log"
			summary={`${checks} check${checks === 1 ? "" : "s"} so far`}
		>
			<ol className="px-4">
				{log.map((entry) => (
					<li
						key={`${entry.kind}-${entry.at}`}
						className="grid grid-cols-[4.25rem_1fr] gap-x-2 py-1.5"
					>
						<time
							dateTime={entry.at}
							className="tabular pt-0.5 text-[13px] font-semibold"
						>
							{formatTime(entry.at)}
						</time>
						<div className="min-w-0">
							<p
								className={cn(
									"text-[15px] font-semibold",
									entry.kind === "watching" && "text-primary",
								)}
							>
								{entry.title}
								{entry.kind !== "watching" && (
									<span className="text-caption text-muted-foreground font-normal">
										{" "}
										· {dayLabel(entry.at)}
									</span>
								)}
							</p>
							<p className="text-caption text-muted-foreground">
								{entry.detail}
							</p>
						</div>
					</li>
				))}
			</ol>
		</Disclosure>
	);
}
