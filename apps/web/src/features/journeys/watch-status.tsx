import { Button } from "@mira/ui/components/button";
import { WarningCircleIcon } from "@phosphor-icons/react";

import {
	daysFromToday,
	formatDay,
	formatTime,
} from "@/features/forecast/format";

export function formatWhen(iso: string) {
	const days = daysFromToday(iso);
	const day = days === 0 ? "today" : days === -1 ? "yesterday" : formatDay(iso);
	return `${day} ${formatTime(iso)}`;
}

export function MonitoringLimits({
	className,
	checkedAt,
}: {
	className?: string;
	checkedAt?: string;
}) {
	return (
		<p className={className}>
			{checkedAt && `Checked at ${formatTime(checkedAt)}. `}Refreshes every 10
			min only while this screen is open. No background alerts.
		</p>
	);
}

export function AlternativesFailure({
	retrying,
	onRetry,
}: {
	retrying: boolean;
	onRetry: () => void;
}) {
	return (
		<div className="flex flex-wrap items-center gap-x-1 text-[15px] font-semibold">
			<span role="alert">Couldn’t check alternatives</span>
			<span aria-hidden>·</span>
			<Button
				variant="ghost"
				className="px-1 underline"
				disabled={retrying}
				onClick={onRetry}
			>
				{retrying ? "Checking…" : "Try again"}
			</Button>
		</div>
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
