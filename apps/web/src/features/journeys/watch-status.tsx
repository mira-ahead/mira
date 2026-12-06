import { Button, buttonVariants } from "@mira/ui/components/button";
import { WarningCircleIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";

import {
	daysFromToday,
	formatDay,
	formatTime,
} from "@/features/forecast/format";

import type { SavedJourney } from "./store";
import { pendingAlert, riskWord, useJourneyWatch } from "./watch";

/** "today 8:02 AM": the day matters for a forecast made yesterday. */
export function formatWhen(iso: string) {
	const days = daysFromToday(iso);
	const day = days === 0 ? "today" : days === -1 ? "yesterday" : formatDay(iso);
	return `${day} ${formatTime(iso)}`;
}

/** What Mira can and cannot do. Shown wherever the watch status is. */
export function MonitoringLimits({ className }: { className?: string }) {
	return (
		<p className={className}>
			Mira re-checks about every 10 minutes while this screen is open. It sends
			no background or push alerts, so open Mira again before you leave.
		</p>
	);
}

/**
 * A failed check is a problem, never "no change needed": an announced alert
 * with a way to try again, and the last good check if there was one.
 */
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

/** The journey's watch status: what was checked, how fresh the data is, and the limits. */
export function WatchStatus({ journey }: { journey: SavedJourney }) {
	const { data, isPending, isError, isFetching, refetch } =
		useJourneyWatch(journey);
	const alert = data?.watch
		? pendingAlert(journey.id, data.watch.checks)
		: null;
	const watching = data !== null;

	return (
		<section aria-labelledby="watch-status-title">
			<h2
				id="watch-status-title"
				className="font-display px-5 pt-9 pb-3 text-[1.1875rem]"
			>
				Mira's watch
			</h2>
			<div className="space-y-3 px-5">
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

				{/* Never reads as all clear while the latest check failed. */}
				{data && !isError ? (
					<p className="text-[15px] font-semibold" aria-live="polite">
						{alert
							? `The ${alert.risk.elevator?.stationName ?? journey.from.name} elevator is ${riskWord(alert.risk)} at ${formatTime(alert.risk.at)}.`
							: data.watch
								? "At-risk elevators on your route, kept as you decided. No change needed unless one gets worse."
								: "No change needed: your elevators look fine for when you reach them."}
					</p>
				) : null}

				{alert?.reopened ? (
					<p role="alert" className="text-caption text-danger font-semibold">
						Conditions got worse since you kept your plan.
					</p>
				) : null}

				{alert && !isError ? (
					<Link
						to="/journeys/$journeyId/recommendation"
						params={{ journeyId: journey.id }}
						className={buttonVariants({ variant: "default" })}
					>
						Show me
					</Link>
				) : null}

				{data ? (
					<dl className="text-caption space-y-1">
						<Fact label={isError ? "Last successful check" : "Last check"}>
							{formatWhen(data.checkedAt)}
						</Fact>
						{data.freshness.reportedAt || data.freshness.forecastMadeAt ? (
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
				) : null}

				{data?.freshness.reportedAt || data?.freshness.forecastMadeAt ? (
					<p className="text-caption text-muted-foreground">
						The check time is when Mira looked. The report and forecast times
						are when the data itself was produced, for the oldest elevator on
						your route.
					</p>
				) : null}

				{watching ? (
					<MonitoringLimits className="text-caption text-muted-foreground" />
				) : null}
			</div>
		</section>
	);
}
