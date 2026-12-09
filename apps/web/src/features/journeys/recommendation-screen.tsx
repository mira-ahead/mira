import { Button } from "@mira/ui/components/button";
import { Skeleton } from "@mira/ui/components/skeleton";
import { cn } from "@mira/ui/lib/utils";
import {
	CaretDownIcon,
	CaretRightIcon,
	EyeIcon,
	WarningCircleIcon,
	WarningIcon,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { MiraAvatar } from "@/components/brand/mira-avatar";
import { BackButton } from "@/components/shell/back-button";
import { ScreenHeader } from "@/components/shell/screen-header";
import { LineBadge } from "@/components/transit/line-badge";
import { StatusGlyph } from "@/components/transit/status-glyph";
import type { ReviewedAlternative } from "@/features/ask-mira/review-alternative";
import { elevatorsQueryOptions } from "@/features/elevators/api/get-elevators";
import { formatPercent, formatTime } from "@/features/forecast/format";
import { NO_ELEVATOR_NEEDED } from "@/features/routes/route-status";
import { elevatorMap, routeLines } from "@/features/routes/route-strip";
import {
	type ElevatorCheck,
	hasEvidence,
	type Route,
	riskWord,
	routeName,
	severity,
	type Watch,
} from "./alert-rule";
import {
	type Advantage,
	advantageOf,
	checkEvidence,
	checkWord,
	type Evidence,
	routeChecksOf,
	weakChecks,
} from "./comparison";
import { deleteJourney, type SavedJourney, saveJourney } from "./store";
import { recordSwitch } from "./switched-routes";
import { keepPlan, useJourneyWatch } from "./watch";
import { formatWhen, MonitoringLimits, WatchFailure } from "./watch-status";

const minutesBetween = (a: string, b: string) =>
	Math.round((Date.parse(a) - Date.parse(b)) / 60_000);

const shortTime = (iso: string) => formatTime(iso).replace(/ (AM|PM)$/, "");

function Chip({ dark, children }: { dark?: boolean; children: string }) {
	return (
		<li
			className={cn(
				"rounded-full px-3 py-1 text-[0.8125rem] font-semibold",
				dark
					? "bg-foreground text-background"
					: "bg-surface/80 text-foreground",
			)}
		>
			{children}
		</li>
	);
}

function CheckGlyph({ check }: { check: ElevatorCheck }) {
	if (!hasEvidence(check))
		return <StatusGlyph state="no_recent_data" size={20} />;
	const level = severity(check);
	if (level === 2) return <StatusGlyph state="out_of_service" size={20} />;
	if (level === 1) {
		return (
			<WarningIcon aria-hidden weight="fill" className="text-warning size-5" />
		);
	}
	return <StatusGlyph state="working" size={20} />;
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
				absent="Forecast unavailable"
			/>
		</p>
	);
}

function Unverified({ children }: { children: string }) {
	return (
		<p className="text-caption text-muted-foreground flex items-center gap-1.5">
			<WarningCircleIcon aria-hidden className="size-4 shrink-0" />
			{children}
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
	const shown = routeChecksOf(route, checks);
	if (shown === "unverified") {
		return (
			<Unverified>Elevator details not verified for this route</Unverified>
		);
	}
	if (shown === "elevator-free") {
		return (
			<p className="text-caption text-success flex items-center gap-1.5 font-semibold">
				<StatusGlyph state="working" size={18} />
				{NO_ELEVATOR_NEEDED}
			</p>
		);
	}
	if (shown === "unchecked") {
		return <Unverified>No elevator check came back for this route</Unverified>;
	}
	return (
		<ul className="space-y-2.5">
			{checks.map((check) => (
				<li
					key={check.elevatorId}
					className="grid grid-cols-[1.25rem_1fr] gap-x-2"
				>
					<span className="mt-0.5">
						<CheckGlyph check={check} />
					</span>
					<div>
						<p className="text-foreground text-[0.9375rem] font-semibold">
							{check.elevator?.stationName ?? "Elevator"} elevator,{" "}
							<span className="tabular">{formatTime(check.at)}</span>
						</p>
						<p className="text-caption text-muted-foreground">
							{checkWord(check, now)}
							{check.median !== null &&
								`, ${formatPercent(check.median)} estimated availability`}
						</p>
						<Freshness check={check} now={now} />
					</div>
				</li>
			))}
		</ul>
	);
}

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
					"text-time tabular mt-1 font-semibold",
					!recommended && "text-muted-foreground",
				)}
			>
				{shortTime(route.departAt)} → {shortTime(route.arriveAt)}
			</p>
			<div className="mt-2 flex items-center gap-1" aria-hidden>
				{routeLines(route, elevators)
					.slice(0, 3)
					.map((line) => (
						<LineBadge key={line.id} line={line} />
					))}
			</div>
			<div className="border-border/60 mt-3 border-t pt-3">
				<ElevatorRows route={route} checks={checks} now={now} />
			</div>
		</section>
	);
}

function Links({ risk }: { risk: ElevatorCheck | null }) {
	const link =
		"text-primary inline-flex min-h-11 items-center gap-1 text-[0.9375rem] font-semibold underline-offset-4 hover:underline";
	return (
		<div className="flex flex-wrap gap-x-4">
			{risk && (
				<Link
					to="/forecast/$elevatorId"
					params={{ elevatorId: risk.elevatorId }}
					search={{ at: risk.at }}
					className={link}
				>
					Forecast details
					<CaretRightIcon aria-hidden className="size-4" />
				</Link>
			)}
			<Link to="/ask" className={link}>
				Ask Mira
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
	advantage: Advantage | null;
}) {
	const { planned, checks, risk, checkedAt } = watch;
	const [open, setOpen] = useState(true);
	const stations = advantage ? avoidedStations(advantage, checks) : null;
	const alternativeRisk = better.checks.filter((check) => check.risky).length;
	const weak = weakChecks(
		[
			{ route: planned, checks },
			{ route: better.route, checks: better.checks },
		],
		checkedAt,
	);
	return (
		<section className="mx-5 mt-4">
			<button
				type="button"
				aria-expanded={open}
				aria-controls="why-body"
				onClick={() => setOpen((value) => !value)}
				className="pressable text-primary inline-flex min-h-11 items-center gap-1 text-[0.9375rem] font-semibold"
			>
				{open ? "Hide the explanation" : "Why does Mira suggest this?"}
				<CaretDownIcon
					aria-hidden
					className={cn("size-4 transition-transform", open && "rotate-180")}
				/>
			</button>
			<div id="why-body" hidden={!open}>
				<ul className="list-disc space-y-1.5 pl-5 text-[0.9375rem] leading-6">
					<li>
						{risk
							? `On ${routeName(planned)}, the ${risk.elevator?.stationName} elevator is ${riskWord(risk)} at ${formatTime(risk.at)}.`
							: `Mira cannot confirm every elevator on ${routeName(planned)}: some reports or forecasts are missing or older than 24 hours.`}
					</li>
					<li>
						{!advantage
							? `${routeName(better.route)} is the route Mira reviewed. `
							: advantage.kind === "avoids"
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
				<Links risk={risk} />
			</div>
		</section>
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
				<BackButton to="/journeys" />
			</div>
			<p className="text-caption text-sky-ink mt-2 flex items-center gap-2 font-semibold">
				<MiraAvatar className="size-9" />
				<span>
					Mira's recommendation
					<span className="block font-normal">
						{journey.from.name} → {journey.to.name}
					</span>
				</span>
			</p>
			{children}
		</header>
	);
}

function Switched({
	journey,
	route,
	switchedId,
}: {
	journey: SavedJourney;
	route: Route;
	switchedId: string;
}) {
	const navigate = useNavigate();
	return (
		<div className="relative flex flex-1 flex-col" role="status">
			<div className="sky absolute inset-x-0 top-0 h-[420px]" aria-hidden />
			<div className="relative flex flex-col items-center px-6 pt-20 text-center">
				<MiraAvatar className="border-surface/70 size-[160px] border-4 shadow-[0_18px_40px_-12px_rgb(232_91_43/0.55)]" />
				<h1 className="font-display mt-7 text-[1.875rem] leading-[2.125rem]">
					You're on {routeName(route)}.
				</h1>
				<p className="text-sky-ink mt-2">
					Leave at {formatTime(route.departAt)} and you'll be at{" "}
					{journey.to.name} by {formatTime(route.arriveAt)}.
				</p>
			</div>
			<p className="text-caption text-muted-foreground bg-surface relative mx-3.5 mt-8 flex items-center gap-1.5 rounded-[22px] p-4">
				<EyeIcon aria-hidden className="size-4 shrink-0" />
				Mira keeps watching your elevators while this app is open.
			</p>
			<div className="relative mt-auto space-y-2 px-4 pt-8 pb-4">
				<Button
					className="w-full"
					onClick={() =>
						void navigate({
							to: "/journeys/$journeyId",
							params: { journeyId: switchedId },
							replace: true,
						})
					}
				>
					See my updated journey
				</Button>
				<Button
					variant="ghost"
					className="w-full"
					onClick={() => void navigate({ to: "/journeys" })}
				>
					Back to journeys
				</Button>
			</div>
		</div>
	);
}

function Recommendation({
	journey,
	watch,
	reviewed,
}: {
	journey: SavedJourney;
	watch: Watch;
	reviewed?: ReviewedAlternative;
}) {
	const navigate = useNavigate();
	const { data: elevatorList } = useQuery(elevatorsQueryOptions);
	const elevators = elevatorMap(elevatorList?.elevators);
	const [switched, setSwitched] = useState<{ route: Route; id: string } | null>(
		null,
	);
	const { planned, checks, risk, better, checkedAt } = watch;
	const advantage =
		better && risk ? advantageOf({ route: planned, checks }, better) : null;
	const keep = () => {
		keepPlan(journey.id, checks);
		void navigate({ to: "/journeys" });
	};
	const switchRoute = (route: Route) => {
		deleteJourney(journey.id);
		const saved = saveJourney({
			from: journey.from,
			to: journey.to,
			departAt: route.departAt,
			arriveAt: route.arriveAt,
			route,
		});
		recordSwitch(saved.id, routeName(planned));
		setSwitched({ route, id: saved.id });
	};

	if (switched) {
		return (
			<Switched
				journey={journey}
				route={switched.route}
				switchedId={switched.id}
			/>
		);
	}

	if (!better || (risk && !advantage)) {
		return (
			<div className="pb-6">
				<ScreenHeader
					backTo="/journeys"
					title="Mira's recommendation"
					subtitle={`${journey.from.name} → ${journey.to.name}`}
				/>
				<div className="space-y-4 px-5">
					<h1 className="font-display text-[1.75rem] leading-9">
						{reviewed
							? "The alternative Mira reviewed is no longer available."
							: `No other step-free route avoids the ${risk?.elevator?.stationName} elevator yet.`}
					</h1>
					<p className="text-muted-foreground">
						{reviewed
							? "It may have left, or its elevator data is out of date. "
							: ""}
						I'll keep looking. Routes whose elevators Mira cannot verify are
						never suggested as safer.
					</p>
					<RouteChoice
						route={planned}
						checks={checks}
						now={checkedAt}
						elevators={elevators}
					/>
					<Links risk={risk} />
					<Button variant="outline" className="w-full" onClick={keep}>
						Keep {routeName(planned)}
					</Button>
				</div>
			</div>
		);
	}

	const sameArrival =
		formatTime(better.route.arriveAt) === formatTime(planned.arriveAt);
	const earlier = minutesBetween(planned.departAt, better.route.departAt);
	const stations = advantage ? avoidedStations(advantage, checks) : null;
	const gain = !advantage
		? "its elevators are confirmed"
		: stations
			? `avoids the ${stations} elevator`
			: "fewer at-risk elevators";

	return (
		<div className="flex flex-1 flex-col">
			<SkyHeader journey={journey}>
				<h1 className="font-display mt-3 text-[1.5rem] leading-7">
					Take {routeName(better.route)}:{" "}
					{sameArrival
						? "same arrival"
						: `arrive by ${formatTime(better.route.arriveAt)}`}
					, {gain}.
				</h1>
				<ul className="mt-3 flex flex-wrap gap-1.5" aria-label="What changes">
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
			<Reasons watch={watch} better={better} advantage={advantage} />
			<MonitoringLimits className="text-caption text-muted-foreground mx-5 mt-2" />
			<div className="border-hairline bg-background/95 sticky bottom-0 mt-auto space-y-2 border-t px-4 pt-3 pb-4 backdrop-blur">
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
				backTo="/journeys"
				title="Mira's recommendation"
				subtitle={`${journey.from.name} → ${journey.to.name}`}
			/>
			{children}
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
	if (!data?.watch) {
		return (
			<Plain journey={journey}>
				<div className="space-y-3 px-5">
					<p>
						{!data
							? "This journey is over: there is nothing left to watch."
							: data.verification === "unverified"
								? "I can't verify the elevators on this route yet, so I can't say it's clear. Check before you leave. I'll tell you if that changes while this screen is open."
								: "No change needed: your journey looks good. I'll tell you if that changes while this screen is open."}
					</p>
					{data && (
						<MonitoringLimits className="text-caption text-muted-foreground" />
					)}
				</div>
			</Plain>
		);
	}
	return (
		<Recommendation journey={journey} watch={data.watch} reviewed={reviewed} />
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
		<div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
			{journey ? (
				<Loaded journey={journey} reviewed={reviewed} />
			) : (
				<>
					<ScreenHeader backTo="/journeys" title="Mira's recommendation" />
					<p className="px-5">
						This journey is no longer saved on this device.
					</p>
				</>
			)}
		</div>
	);
}
