import { Button } from "@mira/ui/components/button";
import { cn } from "@mira/ui/lib/utils";
import { CaretDownIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { useId, useState } from "react";

import {
	daysFromToday,
	formatDay,
	formatTime,
} from "@/features/forecast/format";

import type { SavedJourney } from "./store";
import { useJourneyWatch } from "./watch";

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

export function WatchFreshness({ journey }: { journey: SavedJourney }) {
	const { data, isError } = useJourneyWatch(journey);
	const [open, setOpen] = useState(false);
	const notesId = useId();
	if (!data) return null;
	const hasData =
		data.freshness.reportedAt !== null ||
		data.freshness.forecastMadeAt !== null;

	return (
		<section
			aria-labelledby="watch-freshness-title"
			className="ui-card rounded-panel mx-5 mt-5 px-4 py-3"
		>
			<div className="flex items-center justify-between gap-2">
				<h2 id="watch-freshness-title" className="text-[15px] font-semibold">
					Mira's watch
				</h2>
				<button
					type="button"
					aria-expanded={open}
					aria-controls={notesId}
					onClick={() => setOpen((value) => !value)}
					className="pressable text-caption text-muted-foreground -mr-2 flex min-h-11 items-center gap-1 px-2 font-semibold"
				>
					About these times
					<CaretDownIcon
						aria-hidden
						className={cn("size-4 transition-transform", open && "rotate-180")}
					/>
				</button>
			</div>
			<dl className="text-caption -mt-1 space-y-1 pb-1">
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
						{data.verification === "elevator-free"
							? "No elevator on this route, so there is no report to wait for."
							: "Mira has no elevator report or forecast for this route yet."}
					</p>
				)}
			</dl>
			<div id={notesId} hidden={!open} className="mt-3 space-y-2">
				{hasData ? (
					<p className="text-caption text-muted-foreground">
						The check time is when Mira looked. The report and forecast times
						are when the data itself was produced, for the oldest elevator on
						your route.
					</p>
				) : null}
				<MonitoringLimits className="text-caption text-muted-foreground" />
			</div>
		</section>
	);
}
