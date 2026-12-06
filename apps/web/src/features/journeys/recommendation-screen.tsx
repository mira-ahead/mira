import { Button } from "@mira/ui/components/button";
import { Skeleton } from "@mira/ui/components/skeleton";
import { cn } from "@mira/ui/lib/utils";
import {
	CaretRightIcon,
	CheckCircleIcon,
	WarningIcon,
} from "@phosphor-icons/react";
import { Link, useNavigate } from "@tanstack/react-router";

import { ScreenHeader } from "@/components/shell/screen-header";
import { formatPercent, formatTime } from "@/features/forecast/format";
import {
	type ElevatorCheck,
	type Route,
	routeName,
	type Watch,
} from "./alert-rule";
import { deleteJourney, type SavedJourney, saveJourney } from "./store";
import { keepPlan, LABEL_WORDS, riskWord, useJourneyWatch } from "./watch";
import { MonitoringLimits, WatchFailure } from "./watch-status";

const minutesBetween = (a: string, b: string) =>
	Math.round((Date.parse(a) - Date.parse(b)) / 60_000);

function Chip({ dark, children }: { dark?: boolean; children: string }) {
	return (
		<li
			className={cn(
				"rounded-full px-2.5 py-1 text-[0.8125rem] font-semibold",
				dark ? "ui-dusk" : "bg-card text-foreground",
			)}
		>
			{children}
		</li>
	);
}

function RouteCard({
	title,
	route,
	checks,
	recommended,
}: {
	title: string;
	route: Route;
	checks: ElevatorCheck[];
	recommended?: boolean;
}) {
	return (
		<section
			className={cn(
				"rounded-panel bg-card p-4",
				recommended ? "border-primary border-2" : "border-border border",
			)}
		>
			<div className="text-caption flex justify-between gap-2">
				<h2
					className={cn(
						"font-semibold",
						recommended ? "text-primary" : "text-muted-foreground",
					)}
				>
					{title} · {routeName(route)}
				</h2>
				<span className="text-muted-foreground">{route.durationMin} min</span>
			</div>
			<p className="mt-1 text-[1.25rem] font-semibold tabular-nums">
				{formatTime(route.departAt)} → {formatTime(route.arriveAt)}
			</p>
			<ul className="border-border mt-3 space-y-2 border-t pt-3">
				{checks.length === 0 && (
					<li className="text-success flex items-center gap-1.5 text-[0.9375rem] font-semibold">
						<CheckCircleIcon aria-hidden className="size-5" />
						No elevator needed
					</li>
				)}
				{checks.map((check) => (
					<li key={check.elevatorId} className="flex gap-2">
						{check.risky ? (
							<WarningIcon
								aria-hidden
								className="text-warning mt-0.5 size-5 shrink-0"
							/>
						) : (
							<CheckCircleIcon
								aria-hidden
								className="text-success mt-0.5 size-5 shrink-0"
							/>
						)}
						<div>
							<p className="text-[0.9375rem] font-semibold">
								{check.elevator?.stationName ?? "Elevator"} elevator ·{" "}
								{formatTime(check.at)}
							</p>
							<p className="text-caption text-muted-foreground">
								{check.risky
									? riskWord(check)
									: check.label
										? LABEL_WORDS[check.label]
										: "No forecast"}
								{check.median !== null &&
									` · ${formatPercent(check.median)} estimated availability`}
							</p>
						</div>
					</li>
				))}
			</ul>
		</section>
	);
}

function Links({ risk }: { risk: ElevatorCheck }) {
	return (
		<div className="flex flex-col items-start">
			<Link
				to="/forecast/$elevatorId"
				params={{ elevatorId: risk.elevatorId }}
				search={{ at: risk.at }}
				className="text-primary inline-flex min-h-11 items-center gap-1 px-1 text-[0.9375rem] font-semibold underline-offset-4 hover:underline"
			>
				Forecast for the {risk.elevator?.stationName} elevator
				<CaretRightIcon aria-hidden className="size-4" />
			</Link>
			<Link
				to="/ask"
				className="text-primary inline-flex min-h-11 items-center gap-1 px-1 text-[0.9375rem] font-semibold underline-offset-4 hover:underline"
			>
				Ask Mira about it
				<CaretRightIcon aria-hidden className="size-4" />
			</Link>
		</div>
	);
}

function Recommendation({
	journey,
	watch,
}: {
	journey: SavedJourney;
	watch: Watch;
}) {
	const navigate = useNavigate();
	const { planned, checks, risk, better } = watch;
	const keep = () => {
		keepPlan(journey.id, checks);
		void navigate({ to: "/journeys" });
	};

	if (!better) {
		return (
			<div className="space-y-4 px-5">
				<h1 className="font-display text-[1.75rem] leading-9">
					No other step-free route avoids the {risk.elevator?.stationName}{" "}
					elevator yet.
				</h1>
				<p className="text-muted-foreground">I'll keep looking.</p>
				<RouteCard title="Current plan" route={planned} checks={checks} />
				<Links risk={risk} />
				<Button variant="outline" className="w-full" onClick={keep}>
					Keep {routeName(planned)}
				</Button>
			</div>
		);
	}

	const sameArrival =
		formatTime(better.route.arriveAt) === formatTime(planned.arriveAt);
	const earlier = minutesBetween(planned.departAt, better.route.departAt);
	const elevators =
		better.checks.length === 0
			? "no elevator"
			: better.checks.some((check) => check.risky)
				? "fewer at-risk elevators"
				: "no at-risk elevator";

	return (
		<div className="flex flex-1 flex-col px-4">
			<h1 className="font-display px-1 text-[1.75rem] leading-9">
				Take {routeName(better.route)}:{" "}
				{sameArrival
					? "same arrival"
					: `arrive by ${formatTime(better.route.arriveAt)}`}
				, {elevators}.
			</h1>
			<ul className="mt-3 flex flex-wrap gap-1.5 px-1">
				<Chip dark>
					{sameArrival
						? `Same arrival, ${formatTime(better.route.arriveAt)}`
						: `Arrive ${formatTime(better.route.arriveAt)}`}
				</Chip>
				{earlier !== 0 && (
					<Chip>
						{earlier > 0
							? `Leave ${earlier} min earlier`
							: `Leave ${-earlier} min later`}
					</Chip>
				)}
				<Chip>
					{better.checks.length === 0
						? "No elevator needed"
						: `${elevators.charAt(0).toUpperCase()}${elevators.slice(1)}`}
				</Chip>
			</ul>
			<div className="mt-5 space-y-3">
				<RouteCard
					title="Recommended"
					route={better.route}
					checks={better.checks}
					recommended
				/>
				<RouteCard title="Current plan" route={planned} checks={checks} />
			</div>
			<Links risk={risk} />
			<div className="mt-auto space-y-1 pt-4">
				<Button
					className="w-full"
					onClick={() => {
						// Only on the user's tap: the saved journey takes the new route.
						deleteJourney(journey.id);
						saveJourney({
							from: journey.from,
							to: journey.to,
							departAt: better.route.departAt,
							arriveAt: better.route.arriveAt,
							route: better.route,
						});
						void navigate({ to: "/journeys" });
					}}
				>
					Switch to {routeName(better.route)}
				</Button>
				<Button variant="ghost" className="w-full" onClick={keep}>
					Keep {routeName(planned)}
				</Button>
				<p className="text-caption text-muted-foreground text-center">
					Nothing changes until you choose · last check{" "}
					{formatTime(watch.checkedAt)}
				</p>
				<MonitoringLimits className="text-caption text-muted-foreground text-center" />
			</div>
		</div>
	);
}

function Loaded({ journey }: { journey: SavedJourney }) {
	const { data, isPending, isError, isFetching, refetch } =
		useJourneyWatch(journey);
	if (isPending) {
		return (
			<div className="space-y-3 px-5" aria-busy="true">
				<Skeleton className="h-9 w-64" />
				<Skeleton className="h-64 w-full" />
			</div>
		);
	}
	// A failed check never reads as "No change needed".
	if (isError) {
		return (
			<div className="space-y-3 px-5">
				<WatchFailure
					lastCheckedAt={data?.checkedAt}
					retrying={isFetching}
					onRetry={() => void refetch()}
				/>
				<MonitoringLimits className="text-caption text-muted-foreground" />
			</div>
		);
	}
	if (!data?.watch) {
		return (
			<div className="space-y-3 px-5">
				<p>
					{data
						? "No change needed: your journey looks good. I'll tell you if that changes while this screen is open."
						: "This journey is over: there is nothing left to watch."}
				</p>
				{data && (
					<MonitoringLimits className="text-caption text-muted-foreground" />
				)}
			</div>
		);
	}
	return <Recommendation journey={journey} watch={data.watch} />;
}

export function RecommendationScreen({
	journey,
}: {
	journey: SavedJourney | undefined;
}) {
	return (
		<div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-6">
			<ScreenHeader
				backTo="/journeys"
				title="Mira's recommendation"
				subtitle={journey && `${journey.from.name} → ${journey.to.name}`}
			/>
			{journey ? (
				<Loaded journey={journey} />
			) : (
				<p className="px-5">This journey is no longer saved on this device.</p>
			)}
		</div>
	);
}
