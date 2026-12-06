import { Button, buttonVariants } from "@mira/ui/components/button";
import {
	CheckCircleIcon,
	WarningCircleIcon,
	WarningIcon,
} from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";

import {
	daysFromToday,
	formatDay,
	formatTime,
} from "@/features/forecast/format";

import type { SavedJourney } from "./store";
import { pendingAlert, riskWord, useJourneyWatch } from "./watch";

export function formatWhen(iso: string) {
	const days = daysFromToday(iso);
	const day = days === 0 ? "today" : days === -1 ? "yesterday" : formatDay(iso);
	return `${day} ${formatTime(iso)}`;
}

export function MonitoringLimits({ className }: { className?: string }) {
	return (
		<p className={className}>
			Mira re-checks about every 10 minutes while this screen is open. It sends
			no background or push alerts, so open Mira again before you leave.
		</p>
	);
}

export function WatchFailure({
	lastCheckedAt,
	retrying,
	onRetry,
}: {
	lastCheckedAt?: string;
	retrying: boolean;
	onRetry: () => void;
}) {
	return (
		<div
			role="alert"
			className="bg-danger-surface grid justify-items-start gap-3 rounded-[18px] px-4 py-3"
		>
			<p className="text-caption text-danger flex gap-1.5 font-semibold">
				<WarningCircleIcon
					aria-hidden
					weight="bold"
					className="mt-px size-4 shrink-0"
				/>
				<span>
					Mira couldn't check your elevators. Don't assume your route is clear.
					{lastCheckedAt
						? ` Last successful check: ${formatWhen(lastCheckedAt)}.`
						: " Nothing has been checked yet."}
				</span>
			</p>
			<Button
				variant="secondary"
				size="sm"
				onClick={onRetry}
				disabled={retrying}
			>
				{retrying ? "Checking…" : "Try again"}
			</Button>
		</div>
	);
}

function Fact({ label, children }: { label: string; children: string }) {
	return (
		<div className="flex justify-between gap-4">
			<dt className="text-muted-foreground">{label}</dt>
			<dd className="tabular text-right font-semibold">{children}</dd>
		</div>
	);
}

export function WatchHeadline({ journey }: { journey: SavedJourney }) {
	const { data, isPending, isError, isFetching, refetch } =
		useJourneyWatch(journey);
	const alert = data?.watch
		? pendingAlert(journey.id, data.watch.checks)
		: null;
	const station = alert
		? (alert.risk.elevator?.stationName ?? journey.from.name)
		: null;

	return (
		<section aria-label="Journey status" className="space-y-3 px-5 pb-2">
			{isPending ? (
				<p className="text-caption text-muted-foreground" aria-busy="true">
					Checking your elevators…
				</p>
			) : null}

			{isError ? (
				<WatchFailure
					lastCheckedAt={data?.checkedAt}
					retrying={isFetching}
					onRetry={() => void refetch()}
				/>
			) : null}

			{data === null ? (
				<p className="text-caption text-muted-foreground">
					This journey is over: Mira no longer watches it.
				</p>
			) : null}

			{data && !isError && alert ? (
				<div className="bg-warning-surface grid justify-items-start gap-3 rounded-[18px] px-4 py-3">
					{alert.reopened ? (
						<p role="alert" className="text-caption text-danger font-semibold">
							Conditions got worse since you kept your plan.
						</p>
					) : null}
					<p
						className="flex gap-2 text-[15px] font-semibold"
						aria-live="polite"
					>
						<WarningIcon
							aria-hidden
							weight="fill"
							className="text-warning mt-0.5 size-5 shrink-0"
						/>
						<span>
							The {station} elevator is {riskWord(alert.risk)} at{" "}
							{formatTime(alert.risk.at)}.
						</span>
					</p>
					<Link
						to="/journeys/$journeyId/recommendation"
						params={{ journeyId: journey.id }}
						className={buttonVariants({ variant: "default" })}
					>
						Show me
					</Link>
				</div>
			) : null}

			{data && !isError && !alert ? (
				<p className="flex gap-2 text-[15px] font-semibold" aria-live="polite">
					<CheckCircleIcon
						aria-hidden
						weight="fill"
						className="text-success mt-0.5 size-5 shrink-0"
					/>
					<span>
						{data.watch
							? "At-risk elevators on your route, kept as you decided. No change needed unless one gets worse."
							: "No change needed: your elevators look fine for when you reach them."}
					</span>
				</p>
			) : null}
		</section>
	);
}

export function WatchFreshness({ journey }: { journey: SavedJourney }) {
	const { data, isError } = useJourneyWatch(journey);
	if (!data) return null;
	const hasData =
		data.freshness.reportedAt !== null ||
		data.freshness.forecastMadeAt !== null;

	return (
		<section
			aria-labelledby="watch-freshness-title"
			className="ui-card rounded-panel mx-5 mt-6 space-y-3 p-4"
		>
			<h2 id="watch-freshness-title" className="text-[15px] font-semibold">
				Mira's watch
			</h2>
			<dl className="text-caption space-y-1">
				<Fact label={isError ? "Last successful check" : "Last check"}>
					{formatWhen(data.checkedAt)}
				</Fact>
				{hasData ? (
					<>
						<Fact label="Elevator report from">
							{data.freshness.reportedAt
								? formatWhen(data.freshness.reportedAt)
								: "none"}
						</Fact>
						<Fact label="Forecast made">
							{data.freshness.forecastMadeAt
								? formatWhen(data.freshness.forecastMadeAt)
								: "none"}
						</Fact>
					</>
				) : (
					<p className="text-muted-foreground">
						No elevator on this route, so there is no report to wait for.
					</p>
				)}
			</dl>
			{hasData ? (
				<p className="text-caption text-muted-foreground">
					The check time is when Mira looked. The report and forecast times are
					when the data itself was produced, for the oldest elevator on your
					route.
				</p>
			) : null}
			<MonitoringLimits className="text-caption text-muted-foreground" />
		</section>
	);
}
