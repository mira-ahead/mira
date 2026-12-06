import { Button } from "@mira/ui/components/button";
import { Skeleton } from "@mira/ui/components/skeleton";
import { cn } from "@mira/ui/lib/utils";
import {
	CaretDownIcon,
	CaretRightIcon,
	CheckCircleIcon,
	WarningCircleIcon,
	WarningIcon,
} from "@phosphor-icons/react";
import { Link, useNavigate } from "@tanstack/react-router";

import { ScreenHeader } from "@/components/shell/screen-header";
import { formatPercent, formatTime } from "@/features/forecast/format";
import { elevatorDependencies } from "@/features/routes/dependencies";
import {
	type ElevatorCheck,
	type Route,
	routeName,
	type Watch,
} from "./alert-rule";
import {
	type Advantage,
	advantageOf,
	checkEvidence,
	type Evidence,
	weakChecks,
} from "./comparison";
import { deleteJourney, type SavedJourney, saveJourney } from "./store";
import { keepPlan, LABEL_WORDS, riskWord, useJourneyWatch } from "./watch";
import { formatWhen, MonitoringLimits, WatchFailure } from "./watch-status";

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

function EvidenceWord({
	evidence,
	at,
	present,
	absent,
}: {
	evidence: Evidence;
	at: string | null;
	present: string;
	absent: string;
}) {
	if (evidence === "missing" || at === null) {
		return <span className="text-warning block font-semibold">{absent}</span>;
	}
	return (
		<span
			className={cn(
				"block",
				evidence === "stale" && "text-warning font-semibold",
			)}
		>
			{present} {formatWhen(at)}
			{evidence === "stale" && " (stale)"}
		</span>
	);
}

function Freshness({ check, now }: { check: ElevatorCheck; now: string }) {
	const { report, forecast } = checkEvidence(check, now);
	return (
		<p className="text-caption text-muted-foreground">
			<EvidenceWord
				evidence={report}
				at={check.reportedAt}
				present="Report from"
				absent="No report"
			/>
			<EvidenceWord
				evidence={forecast}
				at={check.madeAt}
				present="Forecast made"
				absent="No forecast"
			/>
		</p>
	);
}

function ElevatorRows({
	route,
	checks,
	now,
}: {
	route: Route;
	checks: ElevatorCheck[];
	now: string;
}) {
	if (!elevatorDependencies(route).verified) {
		return (
			<li className="text-caption text-muted-foreground flex items-center gap-1.5">
				<WarningCircleIcon aria-hidden className="size-5 shrink-0" />
				Elevator details not verified for this route
			</li>
		);
	}
	if (checks.length === 0) {
		return (
			<li className="text-caption text-muted-foreground flex items-center gap-1.5">
				<WarningCircleIcon aria-hidden className="size-5 shrink-0" />
				No elevator check came back for this route
			</li>
		);
	}
	return checks.map((check) => (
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
				<Freshness check={check} now={now} />
			</div>
		</li>
	));
}

function RouteCard({
	title,
	route,
	checks,
	now,
	recommended,
}: {
	title: string;
	route: Route;
	checks: ElevatorCheck[];
	now: string;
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
					{title}: {routeName(route)}
				</h2>
				<span className="text-muted-foreground">{route.durationMin} min</span>
			</div>
			<p className="mt-1 text-[1.25rem] font-semibold tabular-nums">
				{formatTime(route.departAt)} → {formatTime(route.arriveAt)}
			</p>
			<ul className="border-border mt-3 space-y-2 border-t pt-3">
				<ElevatorRows route={route} checks={checks} now={now} />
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

const stationOf = (checks: ElevatorCheck[], elevatorId: string) =>
	checks.find((check) => check.elevatorId === elevatorId)?.elevator
		?.stationName ?? "an";

const plural = (count: number, word: string) =>
	`${count} ${word}${count === 1 ? "" : "s"}`;

function avoidedStations(advantage: Advantage, planned: ElevatorCheck[]) {
	if (advantage.kind !== "avoids") return null;
	const names = [
		...new Set(advantage.elevatorIds.map((id) => stationOf(planned, id))),
	];
	return names.join(" and ");
}

function Reasons({
	watch,
	better,
	advantage,
}: {
	watch: Watch;
	better: NonNullable<Watch["better"]>;
	advantage: Advantage;
}) {
	const { planned, checks, risk, checkedAt } = watch;
	const stations = avoidedStations(advantage, checks);
	const alternativeRisk = better.checks.filter((check) => check.risky).length;
	const weak = weakChecks(
		[
			{ route: planned, checks },
			{ route: better.route, checks: better.checks },
		],
		checkedAt,
	);
	return (
		<details open className="group mt-4 px-1">
			<summary className="text-primary flex min-h-11 cursor-pointer list-none items-center gap-1 text-[0.9375rem] font-semibold">
				Why does Mira suggest this?
				<CaretDownIcon
					aria-hidden
					className="size-4 transition-transform group-open:rotate-180"
				/>
			</summary>
			<ul className="mt-2 list-disc space-y-1.5 pl-5 text-[0.9375rem]">
				<li>
					On {routeName(planned)}, the {risk.elevator?.stationName} elevator is{" "}
					{riskWord(risk)} at {formatTime(risk.at)}.
				</li>
				<li>
					{advantage.kind === "avoids"
						? `${routeName(better.route)} does not use the ${stations} elevator. `
						: `${routeName(better.route)} depends on ${plural(advantage.alternative, "at-risk elevator")} instead of ${advantage.planned}. `}
					{alternativeRisk === 0
						? `Mira checked its ${plural(better.checks.length, "elevator")} and none is at risk.`
						: `${alternativeRisk} of its ${plural(better.checks.length, "elevator")} is still at risk.`}
				</li>
				{weak.length > 0 && (
					<li className="text-warning font-semibold">
						Some reports or forecasts are missing or older than 24 hours, as
						shown under each elevator. Treat this advice as less certain.
					</li>
				)}
			</ul>
		</details>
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
	const { planned, checks, risk, better, checkedAt } = watch;
	const advantage = better
		? advantageOf({ route: planned, checks }, better)
		: null;
	const keep = () => {
		keepPlan(journey.id, checks);
		void navigate({ to: "/journeys" });
	};
	const switchRoute = (route: Route) => {
		deleteJourney(journey.id);
		saveJourney({
			from: journey.from,
			to: journey.to,
			departAt: route.departAt,
			arriveAt: route.arriveAt,
			route,
		});
		void navigate({ to: "/journeys" });
	};

	if (!better || !advantage) {
		return (
			<div className="space-y-4 px-5">
				<h1 className="font-display text-[1.75rem] leading-9">
					No other step-free route avoids the {risk.elevator?.stationName}{" "}
					elevator yet.
				</h1>
				<p className="text-muted-foreground">
					I'll keep looking. Routes whose elevators Mira cannot verify are never
					suggested as safer.
				</p>
				<RouteCard
					title="Current plan"
					route={planned}
					checks={checks}
					now={checkedAt}
				/>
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
	const stations = avoidedStations(advantage, checks);
	const gain = stations
		? `avoids the ${stations} elevator`
		: "fewer at-risk elevators";

	return (
		<div className="flex flex-1 flex-col px-4">
			<h1 className="font-display px-1 text-[1.75rem] leading-9">
				Take {routeName(better.route)}:{" "}
				{sameArrival
					? "same arrival"
					: `arrive by ${formatTime(better.route.arriveAt)}`}
				, {gain}.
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
				<Chip>{`${gain.charAt(0).toUpperCase()}${gain.slice(1)}`}</Chip>
			</ul>
			<div className="mt-5 space-y-3">
				<RouteCard
					title="Recommended"
					route={better.route}
					checks={better.checks}
					now={checkedAt}
					recommended
				/>
				<RouteCard
					title="Current plan"
					route={planned}
					checks={checks}
					now={checkedAt}
				/>
			</div>
			<p className="text-caption text-muted-foreground mt-3 px-1">
				Estimates for the time you reach each elevator.
			</p>
			<Reasons watch={watch} better={better} advantage={advantage} />
			<Links risk={risk} />
			<MonitoringLimits className="text-caption text-muted-foreground mt-2 px-1" />
			<div className="bg-background border-border sticky bottom-0 -mx-4 mt-auto space-y-1 border-t px-4 pt-3 pb-2">
				<Button
					className="w-full"
					aria-describedby="choice-note"
					onClick={() => switchRoute(better.route)}
				>
					Switch to {routeName(better.route)}
				</Button>
				<Button
					variant="ghost"
					className="w-full"
					aria-describedby="choice-note"
					onClick={keep}
				>
					Keep {routeName(planned)}
				</Button>
				<p
					id="choice-note"
					className="text-caption text-muted-foreground text-center"
				>
					Nothing changes until you choose, last check {formatTime(checkedAt)}
				</p>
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
