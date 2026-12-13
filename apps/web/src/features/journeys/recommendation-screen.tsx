import { Button } from "@mira/ui/components/button";
import { Skeleton } from "@mira/ui/components/skeleton";
import { cn } from "@mira/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import { MiraAvatar } from "@/components/brand/mira-avatar";
import { ScreenHeader } from "@/components/shell/screen-header";
import { LineBadge } from "@/components/transit/line-badge";
import type { ReviewedAlternative } from "@/features/ask-mira/review-alternative";
import { elevatorsQueryOptions } from "@/features/elevators/api/get-elevators";
import { formatTime } from "@/features/forecast/format";
import { elevatorMap, routeLines } from "@/features/routes/route-strip";
import {
	type ElevatorCheck,
	type Route,
	routeName,
	type Watch,
} from "./alert-rule";
import { type Advantage, advantageOf } from "./comparison";
import { ElevatorRows } from "./elevator-rows";
import { arrivalWarning, statusMessage } from "./status-message";
import { changeRoute, type SavedJourney } from "./store";
import { recordSwitch } from "./switched-routes";
import { keepPlan, resetKeptPlan, useJourneyWatch } from "./watch";
import {
	AlternativesFailure,
	MonitoringLimits,
	WatchFailure,
} from "./watch-status";

const minutesBetween = (a: string, b: string) =>
	Math.round((Date.parse(a) - Date.parse(b)) / 60_000);

function RouteChoice({
	route,
	checks,
	now,
	recommended,
	elevators,
}: {
	route: Route;
	checks: ElevatorCheck[];
	now: string;
	recommended?: boolean;
	elevators: ReturnType<typeof elevatorMap>;
}) {
	const label = recommended ? "Recommended" : "Current plan";
	return (
		<section
			aria-label={`${label}: ${routeName(route)}`}
			className={cn(
				"bg-surface rounded-[22px] border p-4",
				recommended ? "border-primary/70 border-2" : "border-border/70",
			)}
		>
			<div className="flex items-center justify-between gap-3">
				<span
					className={cn(
						"text-caption font-semibold",
						recommended ? "text-primary" : "text-muted-foreground",
					)}
				>
					{label}, {routeName(route)}
				</span>
				<span className="text-caption text-muted-foreground tabular shrink-0">
					{route.durationMin} min
				</span>
			</div>
			<p
				className={cn(
					"tabular mt-1 text-[1.0625rem] font-semibold",
					!recommended && "text-muted-foreground",
				)}
			>
				<span className="whitespace-nowrap">
					Leave {formatTime(route.departAt)}
				</span>
				{" · "}
				<span className="whitespace-nowrap">
					Arrive {formatTime(route.arriveAt)}
				</span>
			</p>
			<div className="mt-2 flex items-center gap-1" aria-hidden>
				{routeLines(route, elevators)
					.slice(0, 3)
					.map((line) => (
						<LineBadge key={line.id} line={line} />
					))}
			</div>
			<div className="border-border/60 mt-3 border-t pt-3">
				{checks.length ? (
					<details>
						<summary className="cursor-pointer py-2 font-semibold">
							{recommended ? "Likely available at passage" : "Elevator checks"}{" "}
							· {checks.length}
						</summary>
						<ElevatorRows route={route} checks={checks} now={now} />
					</details>
				) : (
					<ElevatorRows route={route} checks={checks} now={now} />
				)}
			</div>
		</section>
	);
}

const stationOf = (checks: ElevatorCheck[], elevatorId: string) =>
	checks.find((check) => check.elevatorId === elevatorId)?.elevator
		?.stationName ?? elevatorId;

function avoidedStations(advantage: Advantage, planned: ElevatorCheck[]) {
	if (advantage.kind !== "avoids") return null;
	const names = [
		...new Set(advantage.elevatorIds.map((id) => stationOf(planned, id))),
	];
	return names.join(" and ");
}

function ReturnLink({ journey }: { journey: SavedJourney }) {
	return (
		<Link
			to="/journeys/$journeyId"
			params={{ journeyId: journey.id }}
			replace
			className="inline-flex min-h-11 items-center font-semibold"
		>
			← Back to journey
		</Link>
	);
}
function SkyHeader({
	journey,
	children,
}: {
	journey: SavedJourney;
	children?: ReactNode;
}) {
	return (
		<header className="sky px-5 pt-[max(12px,env(safe-area-inset-top))] pb-8">
			<div className="flex h-12 items-center">
				<ReturnLink journey={journey} />
			</div>
			<p className="text-caption text-sky-ink mt-2 flex items-center gap-2 font-semibold">
				<MiraAvatar className="size-9" />
				<span>
					Compare routes
					<span className="block font-normal">
						{journey.from.name} → {journey.to.name}
					</span>
				</span>
			</p>
			{children}
		</header>
	);
}

function Recommendation({
	journey,
	watch,
	isFetching,
	refetch,
}: {
	journey: SavedJourney;
	watch: Watch;
	isFetching: boolean;
	refetch: ReturnType<typeof useJourneyWatch>["refetch"];
}) {
	const navigate = useNavigate();
	const { data: elevatorList } = useQuery(elevatorsQueryOptions);
	const elevators = elevatorMap(elevatorList?.elevators);
	const [failed, setFailed] = useState(false);

	const { planned, checks, risk, better, checkedAt } = watch;
	const advantage =
		better && risk ? advantageOf({ route: planned, checks }, better) : null;
	const back = () =>
		void navigate({
			to: "/journeys/$journeyId",
			params: { journeyId: journey.id },
			replace: true,
		});
	const keep = () => {
		keepPlan(journey.id, checks);
		back();
	};
	const switchRoute = async (route: Route) => {
		const result = await refetch();
		const updated = result.data?.watch?.better?.route;
		if (
			result.isError ||
			!updated ||
			route.id !== updated.id ||
			route.departAt !== updated.departAt ||
			route.arriveAt !== updated.arriveAt ||
			!changeRoute(journey, updated)
		) {
			setFailed(true);
			return;
		}
		resetKeptPlan(journey.id);
		recordSwitch(journey.id, routeName(planned));
		toast.success(`Journey updated · ${routeName(updated)}`, {
			position: "bottom-center",
		});
		back();
	};
	if (failed || !better || (risk && !advantage))
		return (
			<Plain journey={journey}>
				<p className="px-5" role="alert">
					This alternative changed or can’t be verified. Your journey hasn’t
					changed.
				</p>
			</Plain>
		);
	const warning = arrivalWarning(better.route.arriveAt, journey.arriveBy);
	const difference = minutesBetween(better.route.arriveAt, planned.arriveAt);
	const earlier = minutesBetween(planned.departAt, better.route.departAt);
	const stations = advantage ? avoidedStations(advantage, checks) : null;
	return (
		<div className="flex flex-1 flex-col">
			<SkyHeader journey={journey}>
				<h1 className="font-display mt-3 text-[1.5rem] leading-7">
					{stations
						? `Avoids the ${stations} elevator`
						: better.checks.length
							? "Fresh reports and forecasts"
							: "No elevator needed"}
				</h1>
				<p className="mt-2 font-semibold">
					{difference === 0
						? "Same arrival"
						: `Arrive ${Math.abs(difference)} min ${difference > 0 ? "later" : "earlier"}`}
					{earlier !== 0 &&
						` · Leave ${Math.abs(earlier)} min ${earlier > 0 ? "earlier" : "later"}`}
				</p>
				{warning && <p className="mt-2 font-semibold">{warning}</p>}
			</SkyHeader>
			<div className="-mt-3 space-y-2 px-3.5">
				<RouteChoice
					route={better.route}
					checks={better.checks}
					now={checkedAt}
					elevators={elevators}
					recommended
				/>
				<RouteChoice
					route={planned}
					checks={checks}
					now={checkedAt}
					elevators={elevators}
				/>
				<p className="text-caption text-muted-foreground px-1.5 pt-1">
					Estimates for the time you reach each elevator.
				</p>
			</div>
			<Link
				to="/ask"
				search={{ journey: journey.id }}
				className="mx-5 inline-flex min-h-11 items-center font-semibold"
			>
				Ask Mira about this journey
			</Link>
			<div className="border-hairline bg-background/95 sticky bottom-0 mt-auto space-y-2 border-t px-4 pt-3 pb-4 backdrop-blur">
				<Button
					className="h-auto min-h-12 w-full whitespace-normal"
					aria-describedby="choice-note"
					disabled={isFetching}
					onClick={() => void switchRoute(better.route)}
				>
					Switch to {routeName(better.route)}
				</Button>
				<Button
					variant="ghost"
					className="h-auto min-h-12 w-full whitespace-normal"
					aria-describedby="choice-note"
					disabled={isFetching}
					onClick={keep}
				>
					Keep {routeName(planned)}
				</Button>
				<p
					id="choice-note"
					className="text-caption text-muted-foreground text-center"
				>
					Checked at {formatTime(checkedAt)} · Reports update a few times a day
				</p>
			</div>
		</div>
	);
}

function Plain({
	journey,
	children,
}: {
	journey: SavedJourney;
	children: ReactNode;
}) {
	return (
		<>
			<ScreenHeader
				title="Compare routes"
				subtitle={`${journey.from.name} → ${journey.to.name}`}
			/>
			{children}
			<div className="px-5">
				<ReturnLink journey={journey} />
			</div>
		</>
	);
}

function Loaded({
	journey,
	reviewed,
}: {
	journey: SavedJourney;
	reviewed?: ReviewedAlternative;
}) {
	const { data, isPending, isError, isFetching, refetch } = useJourneyWatch(
		journey,
		reviewed,
	);
	if (isPending) {
		return (
			<Plain journey={journey}>
				<div className="space-y-3 px-5" aria-busy="true">
					<Skeleton className="h-9 w-64" />
					<Skeleton className="h-64 w-full" />
				</div>
			</Plain>
		);
	}
	if (isError) {
		return (
			<Plain journey={journey}>
				<div className="space-y-3 px-5">
					<WatchFailure
						lastCheckedAt={data?.checkedAt}
						retrying={isFetching}
						onRetry={() => void refetch()}
					/>
					<MonitoringLimits className="text-caption text-muted-foreground" />
				</div>
			</Plain>
		);
	}
	if (data?.watch?.alternativesFailed)
		return (
			<Plain journey={journey}>
				<div className="space-y-2 px-5">
					<p>{statusMessage(data)}</p>
					<AlternativesFailure
						retrying={isFetching}
						onRetry={() => void refetch()}
					/>
				</div>
			</Plain>
		);
	if (!data?.watch) {
		return (
			<Plain journey={journey}>
				<div className="space-y-3 px-5">
					<p>
						{!data
							? "This journey is over."
							: "This alternative is unavailable or its elevator data can’t be verified. Your route hasn’t changed."}
					</p>
					{data && (
						<MonitoringLimits className="text-caption text-muted-foreground" />
					)}
				</div>
			</Plain>
		);
	}
	return (
		<Recommendation
			journey={journey}
			watch={data.watch}
			refetch={refetch}
			isFetching={isFetching}
		/>
	);
}

export function RecommendationScreen({
	journey,
	reviewed,
}: {
	journey: SavedJourney | undefined;
	reviewed?: ReviewedAlternative;
}) {
	return (
		<div className="flex min-h-0 flex-1 scroll-pb-48 flex-col overflow-y-auto">
			{journey ? (
				<Loaded journey={journey} reviewed={reviewed} />
			) : (
				<>
					<ScreenHeader backTo="/journeys" title="Compare routes" />
					<p className="px-5">
						This journey is no longer saved on this device.
					</p>
				</>
			)}
		</div>
	);
}
