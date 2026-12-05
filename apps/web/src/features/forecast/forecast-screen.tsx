import { Button, buttonVariants } from "@mira/ui/components/button";
import { Skeleton } from "@mira/ui/components/skeleton";
import { cn } from "@mira/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { ScreenHeader } from "@/components/shell/screen-header";
import { StatusGlyph } from "@/components/transit/status-glyph";
import {
	type Elevator,
	elevatorQueryOptions,
} from "@/features/elevators/api/get-elevators";
import { ELEVATOR_STATES } from "@/features/elevators/constants";

// IDFM reason codes; any other code is shown as is.
const REASONS: Record<string, string> = { liftFailure: "Breakdown" };

const PARIS = { timeZone: "Europe/Paris" } as const;
const timeFormat = new Intl.DateTimeFormat("en-GB", {
	...PARIS,
	hour: "numeric",
	minute: "2-digit",
});
const dayFormat = new Intl.DateTimeFormat("en-GB", {
	...PARIS,
	weekday: "short",
	day: "numeric",
	month: "short",
});
// en-CA formats a Paris date as YYYY-MM-DD, which Date.parse reads as UTC midnight.
const dateKey = new Intl.DateTimeFormat("en-CA", PARIS);

function reportedAtLabel(reportedAt: string) {
	const date = new Date(reportedAt);
	const time = timeFormat.format(date);
	const daysAgo =
		(Date.parse(dateKey.format(new Date())) -
			Date.parse(dateKey.format(date))) /
		86_400_000;
	// An older report gets its day, so "No recent data" never reads like a fresh time.
	if (daysAgo === 0) return `Reported at ${time}`;
	if (daysAgo === 1) return `Reported yesterday at ${time}`;
	return `Reported on ${dayFormat.format(date)} at ${time}`;
}

export function ForecastScreen({ elevatorId }: { elevatorId: string }) {
	const {
		data: elevator,
		isPending,
		isError,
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
				<ElevatorDetails elevator={elevator} />
			) : isError ? (
				<div className="grid justify-items-start gap-4 px-5">
					<p role="alert" className="text-caption text-danger">
						We couldn't load this elevator.
					</p>
					<Button variant="outline" onClick={() => refetch()}>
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

function ElevatorDetails({ elevator }: { elevator: Elevator }) {
	const state = ELEVATOR_STATES[elevator.state];

	return (
		<>
			<section
				aria-labelledby="reported-title"
				className="rounded-panel ui-card mx-4 px-4 py-4"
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
					<time dateTime={elevator.reportedAt}>
						{reportedAtLabel(elevator.reportedAt)}
					</time>{" "}
					· Île-de-France Mobilités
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

function ForecastSkeleton() {
	return (
		<div aria-busy>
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
