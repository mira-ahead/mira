import { cn } from "@mira/ui/lib/utils";
import { CaretRightIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { useState } from "react";

import { LineBadge } from "@/components/transit/line-badge";
import { StatusGlyph } from "@/components/transit/status-glyph";
import type { Elevator } from "@/features/elevators/api/get-elevators";
import { ELEVATOR_STATES } from "@/features/elevators/constants";
import { formatTime } from "@/features/forecast/format";

const FIRST_ROWS = 5;

function summary(elevators: Elevator[], searching: boolean) {
	if (elevators.length === 0)
		return searching
			? "No matching station"
			: "No elevators in this part of the map";
	const latest = new Date(
		Math.max(...elevators.map(({ reportedAt }) => Date.parse(reportedAt))),
	).toISOString();
	const attention = elevators.filter(({ state }) => state !== "working").length;
	const status = attention
		? `${attention} need${attention === 1 ? "s" : ""} attention`
		: "all reported working";
	return `Updated at ${formatTime(latest)} · ${status}`;
}

/** Elevators in view, already sorted worst first. */
export function ElevatorConditions({
	elevators,
	isPending,
	searching,
	isError,
}: {
	elevators: Elevator[];
	isPending: boolean;
	searching: boolean;
	isError: boolean;
}) {
	const [showAll, setShowAll] = useState(false);
	const shown = showAll ? elevators : elevators.slice(0, FIRST_ROWS);

	return (
		<section aria-labelledby="elevators-title">
			<h2
				id="elevators-title"
				className="font-display text-foreground px-5 pt-9 pb-3 text-[1.1875rem]"
			>
				Elevator conditions
			</h2>
			{/* The sheet already says the request failed. */}
			{!isError && (
				<p className="text-caption text-muted-foreground -mt-2 px-5 pb-3">
					{isPending
						? "Loading the latest reports…"
						: summary(elevators, searching)}
				</p>
			)}
			<ul
				aria-labelledby="elevators-title"
				className="flex flex-col gap-2.5 px-4"
			>
				{shown.map((elevator) => (
					<li key={elevator.id}>
						<Link
							to="/forecast/$elevatorId"
							params={{ elevatorId: elevator.id }}
							className="pressable ui-card flex min-h-[4.25rem] items-center gap-3 rounded-[18px] px-4 py-3 hover:bg-white"
						>
							<span className="min-w-0 flex-1">
								<span className="flex flex-wrap items-center gap-1.5 text-base font-semibold">
									{elevator.stationName}
									{elevator.lines.map((line) => (
										<LineBadge key={line.id} line={line} />
									))}
								</span>
								<span className="text-caption mt-0.5 flex items-center gap-x-2">
									<span
										className={cn(
											"inline-flex shrink-0 items-center gap-1.5 font-semibold",
											ELEVATOR_STATES[elevator.state].text,
										)}
									>
										<StatusGlyph state={elevator.state} size={16} />
										{ELEVATOR_STATES[elevator.state].label}
									</span>
									<span className="text-muted-foreground truncate">
										{elevator.situation}
									</span>
								</span>
							</span>
							<CaretRightIcon
								aria-hidden
								className="text-muted-foreground size-4 shrink-0"
							/>
						</Link>
					</li>
				))}
			</ul>
			{!showAll && elevators.length > FIRST_ROWS && (
				<button
					type="button"
					onClick={() => setShowAll(true)}
					className="pressable text-primary mx-5 mt-2 min-h-11 text-[0.9375rem] font-semibold"
				>
					Show all {elevators.length} elevators
				</button>
			)}
		</section>
	);
}
