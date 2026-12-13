import { Button, buttonVariants } from "@mira/ui/components/button";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@mira/ui/components/collapsible";
import { Skeleton } from "@mira/ui/components/skeleton";
import { cn } from "@mira/ui/lib/utils";
import { CaretDownIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { ScreenHeader } from "@/components/shell/screen-header";
import { StatusGlyph } from "@/components/transit/status-glyph";
import {
	type Elevator,
	elevatorQueryOptions,
} from "@/features/elevators/api/get-elevators";
import { ELEVATOR_STATES } from "@/features/elevators/constants";

import { forecastQueryOptions } from "./api/get-forecast";
import { ForecastChart } from "./forecast-chart";
import { daysFromToday, formatDay, formatPercent, formatTime } from "./format";

// IDFM reason codes; any other code is shown as is.
const REASONS: Record<string, string> = { liftFailure: "Breakdown" };

// Same limit as the server: past it, the state becomes no_recent_data.
const STALE_AFTER_MS = 24 * 60 * 60 * 1000;

// "at 1:56 PM", "yesterday at 11:40 PM" or "on Thu 3 Dec at 9:35 AM", in Paris time.
function whenLabel(iso: string) {
	const time = formatTime(iso);
	const days = daysFromToday(iso);
	if (days === 0) return `at ${time}`;
	if (days === -1) return `yesterday at ${time}`;
	return `on ${formatDay(iso)} at ${time}`;
}

function reportLine({ state, reportedAt }: Elevator) {
	const when = whenLabel(reportedAt);
	// no_recent_data on a fresh reading means IDFM sent no usable status, not a missing report.
	const fresh = Date.now() - Date.parse(reportedAt) <= STALE_AFTER_MS;
	return state === "no_recent_data" && fresh
		? `Île-de-France Mobilités gave no status ${when}`
		: `Reported ${when} · Île-de-France Mobilités`;
}

function dayPrefix(at: string) {
	const days = daysFromToday(at);
	if (days === 0) return "At";
	if (days === 1) return "Tomorrow at";
	return `${formatDay(at)} at`;
}

function issuedDay(madeAt: string) {
	const days = daysFromToday(madeAt);
	if (days === 0) return "Today";
	if (days === -1) return "Yesterday";
	return formatDay(madeAt);
}

export const LABELS = {
	likely_available: { label: "Likely available", tone: "text-success" },
	uncertain: { label: "Uncertain", tone: "text-warning" },
	unavailable: { label: "Unavailable", tone: "text-danger" },
} as const;

export function ForecastScreen({
	elevatorId,
	at,
}: {
	elevatorId: string;
	at?: string;
}) {
	const {
		data: elevator,
		isPending,
		isError,
		isFetching,
		refetch,
	} = useQuery(elevatorQueryOptions(elevatorId));
	const notFound = elevator === null;

	return (
		<div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-8">
			<ScreenHeader
				backTo="/explore"
				title={
					elevator?.stationName ??
					(notFound ? "Elevator not found" : "Elevator")
				}
				subtitle={elevator?.direction}
			/>
			{/* Data first: a failed background refetch keeps the data and sets isError. */}
			{isPending ? (
				<ForecastSkeleton />
			) : elevator ? (
				<>
					<ElevatorDetails elevator={elevator} at={at} />
					<Link
						to="/ask"
						search={{ elevator: elevator.id }}
						className={buttonVariants({
							variant: "outline",
							className: "mx-5 mt-4",
						})}
					>
						Ask Mira about this elevator
					</Link>
				</>
			) : isError ? (
				<div className="grid justify-items-start gap-4 px-5">
					<p role="alert" className="text-caption text-danger">
						We couldn't load this elevator.
					</p>
					<Button
						variant="outline"
						disabled={isFetching}
						onClick={() => refetch()}
					>
						Try again
					</Button>
				</div>
			) : (
				<div className="grid justify-items-start gap-4 px-5">
					<p className="text-caption text-muted-foreground">
						We couldn't find this elevator.
					</p>
					<Link
						to="/explore"
						className={buttonVariants({ variant: "outline" })}
					>
						Back to Explore
					</Link>
				</div>
			)}
		</div>
	);
}

function ElevatorDetails({
	elevator,
	at,
}: {
	elevator: Elevator;
	at?: string;
}) {
	const state = ELEVATOR_STATES[elevator.state];

	return (
		<>
			<ExpectedAvailability elevatorId={elevator.id} at={at} />
			<section
				aria-labelledby="reported-title"
				className="rounded-panel ui-card mx-4 mt-3 px-4 py-4"
			>
				<h2
					id="reported-title"
					className="text-caption text-muted-foreground font-semibold"
				>
					Latest report
				</h2>
				<p
					className={cn(
						"mt-1.5 flex items-center gap-1.5 text-[1.25rem] leading-7 font-semibold",
						state.text,
					)}
				>
					<StatusGlyph state={elevator.state} />
					{state.label}
				</p>
				<p className="text-caption text-muted-foreground tabular mt-1">
					<time dateTime={elevator.reportedAt}>{reportLine(elevator)}</time>
				</p>
				{/* A stale report keeps its old reason, which would read as a current breakdown. */}
				{elevator.state === "out_of_service" && elevator.reason && (
					<p className="text-caption text-danger mt-0.5 font-semibold">
						{REASONS[elevator.reason] ?? elevator.reason}
					</p>
				)}
			</section>
			<section aria-labelledby="where-title" className="px-5 pt-5">
				<h2
					id="where-title"
					className="text-caption text-muted-foreground font-semibold"
				>
					Where it is
				</h2>
				<p className="mt-1 max-w-[60ch] text-[15px] leading-6 break-words">
					{elevator.situation}
				</p>
			</section>
		</>
	);
}

// What Mira expects at `at`, kept apart from the latest report: an estimate, never a certainty.
function ExpectedAvailability({
	elevatorId,
	at,
}: {
	elevatorId: string;
	at?: string;
}) {
	const {
		data: forecast,
		isPending,
		isError,
		isFetching,
		refetch,
	} = useQuery(forecastQueryOptions(elevatorId, at));
	const ready = forecast && !("error" in forecast) ? forecast : undefined;

	return (
		<section
			aria-labelledby="expected-title"
			aria-busy={isPending}
			aria-live="polite"
			className="rounded-panel ui-card mx-4 px-4 py-4"
		>
			<h2
				id="expected-title"
				className="text-caption text-muted-foreground font-semibold"
			>
				{ready ? `${dayPrefix(ready.at)} ${formatTime(ready.at)}` : "Forecast"}
			</h2>
			{ready ? (
				<>
					<p className="tabular mt-2 flex flex-wrap items-baseline gap-x-2">
						<span className="text-[2rem] leading-9 font-semibold tracking-[-0.02em]">
							{formatPercent(ready.median)}
						</span>
						<span className="text-[1rem] font-medium">
							estimated availability
						</span>
					</p>
					<p
						className={cn(
							"mt-1 flex items-center gap-1.5 text-[0.9375rem] font-semibold",
							LABELS[ready.label].tone,
						)}
					>
						<ForecastGlyph label={ready.label} median={ready.median} />
						{LABELS[ready.label].label}
					</p>
					<dl className="mt-3 grid gap-1 text-[0.9375rem]">
						<div className="flex flex-wrap gap-x-2">
							<dt className="text-muted-foreground">Likely range</dt>
							<dd className="tabular font-semibold">
								Between {formatPercent(ready.low)} and{" "}
								{formatPercent(ready.high)}
							</dd>
						</div>
						<div className="flex flex-wrap gap-x-2">
							<dt className="text-muted-foreground">Forecast updated</dt>
							<dd className="tabular font-semibold">
								{issuedDay(ready.madeAt)}, {formatTime(ready.madeAt)}
							</dd>
						</div>
					</dl>
					<Collapsible className="border-border/60 mt-3 border-t">
						<CollapsibleTrigger className="group pressable text-caption flex min-h-11 w-full items-center gap-1.5 font-semibold">
							Hourly chart
							<CaretDownIcon
								aria-hidden
								className="ml-auto size-4 transition-transform duration-200 group-data-[panel-open]:rotate-180"
							/>
						</CollapsibleTrigger>
						<CollapsibleContent className="pt-1">
							<ForecastChart forecast={ready} />
						</CollapsibleContent>
					</Collapsible>
				</>
			) : isPending ? (
				<div className="mt-2 space-y-2">
					<span className="sr-only">Loading the forecast</span>
					<Skeleton className="h-8 w-32" />
					<Skeleton className="h-4 w-48" />
				</div>
			) : isError ? (
				<div className="mt-1 grid justify-items-start gap-3">
					<p className="text-danger text-[0.9375rem]">
						We couldn't load the forecast.
					</p>
					<Button
						variant="outline"
						disabled={isFetching}
						onClick={() => refetch()}
					>
						Try again
					</Button>
				</div>
			) : (
				<p className="mt-1 text-[0.9375rem]">
					{forecast &&
					"error" in forecast &&
					forecast.error === "forecast_not_found"
						? "No forecast for this elevator yet."
						: "No forecast for this time. Forecasts cover the next 24 hours."}
				</p>
			)}
		</section>
	);
}

// The prototype's forecast glyph: a ring whose arc is the median, with the label's mark inside.
export function ForecastGlyph({
	label,
	median,
}: {
	label: keyof typeof LABELS;
	median: number;
}) {
	const circumference = 2 * Math.PI * 8;
	return (
		<svg
			viewBox="0 0 20 20"
			width={18}
			height={18}
			className="shrink-0"
			aria-hidden
		>
			<circle
				cx="10"
				cy="10"
				r="8"
				fill="var(--surface)"
				stroke="var(--track)"
				strokeWidth="2.6"
			/>
			<circle
				cx="10"
				cy="10"
				r="8"
				fill="none"
				stroke="currentColor"
				strokeWidth="2.6"
				strokeDasharray={`${circumference * Math.max(0.04, Math.min(1, median))} ${circumference}`}
				strokeLinecap="round"
				transform="rotate(-90 10 10)"
			/>
			{label === "likely_available" && (
				<path
					d="M6.2 10.3l2.5 2.4 5.1-5.2"
					fill="none"
					stroke="currentColor"
					strokeWidth="2"
					strokeLinecap="round"
					strokeLinejoin="round"
				/>
			)}
			{label === "uncertain" && (
				<>
					<path
						d="M10 5.6v5.2"
						stroke="currentColor"
						strokeWidth="2.1"
						strokeLinecap="round"
					/>
					<circle cx="10" cy="14" r="1.25" fill="currentColor" />
				</>
			)}
			{label === "unavailable" && (
				<path
					d="M7.1 7.1l5.8 5.8M12.9 7.1l-5.8 5.8"
					stroke="currentColor"
					strokeWidth="2"
					strokeLinecap="round"
				/>
			)}
		</svg>
	);
}

function ForecastSkeleton() {
	return (
		<div role="status" aria-busy>
			<span className="sr-only">Loading the elevator</span>
			<div className="rounded-panel ui-card mx-4 grid gap-2 px-4 py-4">
				<Skeleton className="h-4 w-24" />
				<Skeleton className="h-7 w-40" />
				<Skeleton className="h-4 w-52" />
			</div>
			<div className="grid gap-2 px-5 pt-5">
				<Skeleton className="h-4 w-20" />
				<Skeleton className="h-5 w-full" />
				<Skeleton className="h-5 w-4/5" />
			</div>
		</div>
	);
}
