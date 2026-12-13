import { cn } from "@mira/ui/lib/utils";
import { WarningCircleIcon, WarningIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { StatusGlyph } from "@/components/transit/status-glyph";
import { formatPercent, formatTime } from "@/features/forecast/format";
import { NO_ELEVATOR_NEEDED } from "@/features/routes/route-status";
import {
	type ElevatorCheck,
	hasEvidence,
	LABEL_WORDS,
	type Route,
	severity,
} from "./alert-rule";
import { checkEvidence, type Evidence, routeChecksOf } from "./comparison";
import { liftName } from "./status-message";
import { formatWhen } from "./watch-status";

function CheckGlyph({ check, now }: { check: ElevatorCheck; now: string }) {
	if (!hasEvidence(check))
		return <StatusGlyph state="no_recent_data" size={20} />;
	const level = severity(check);
	if (level === 2) return <StatusGlyph state="out_of_service" size={20} />;
	if (level === 1) {
		return (
			<WarningIcon aria-hidden weight="fill" className="text-warning size-5" />
		);
	}
	const { report, forecast } = checkEvidence(check, now);
	return (
		<StatusGlyph
			state={
				report === "fresh" &&
				forecast === "fresh" &&
				check.elevator?.state === "working" &&
				check.label === "likely_available"
					? "working"
					: "no_recent_data"
			}
			size={20}
		/>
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

export function ElevatorRows({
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
						<CheckGlyph check={check} now={now} />
					</span>
					<div>
						<p className="text-foreground text-[0.9375rem] font-semibold">
							{liftName(check)},{" "}
							<span className="tabular">{formatTime(check.at)}</span>
						</p>
						<p className="text-caption text-muted-foreground">
							{check.elevator?.state === "out_of_service"
								? "Reported out of service"
								: check.elevator?.state === "working"
									? "Reported working"
									: "No usable report"}
							{check.label && (
								<span className="block">
									Forecast:{" "}
									{check.label === "unavailable"
										? "likely out of service"
										: LABEL_WORDS[check.label]}
									{check.median !== null && ` · ${formatPercent(check.median)}`}
								</span>
							)}
						</p>
						<Freshness check={check} now={now} />
						<Link
							className="text-brand inline-flex min-h-11 items-center font-semibold"
							to="/forecast/$elevatorId"
							params={{ elevatorId: check.elevatorId }}
							search={{ at: check.at }}
						>
							Forecast details
						</Link>
					</div>
				</li>
			))}
		</ul>
	);
}
