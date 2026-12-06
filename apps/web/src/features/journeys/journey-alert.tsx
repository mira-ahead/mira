import { buttonVariants } from "@mira/ui/components/button";
import { cn } from "@mira/ui/lib/utils";
import { ClockIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { useId, useReducer, useState } from "react";

import { formatPercent, formatTime } from "@/features/forecast/format";

import { routeName } from "./alert-rule";
import type { SavedJourney } from "./store";
import { keepPlan, pendingAlert, riskWord, useJourneyWatch } from "./watch";
import { WatchFailure } from "./watch-status";

/** Mira's alert for one saved journey; renders nothing while the journey looks good. */
export function JourneyAlert({ journey }: { journey: SavedJourney }) {
	const { data, isError, isFetching, refetch } = useJourneyWatch(journey);
	// Re-reads what was kept after "Keep plan".
	const [, refresh] = useReducer((n: number) => n + 1, 0);
	const [why, setWhy] = useState(false);
	const whyId = useId();

	// A failed check is shown, never skipped: no alert must not read as all clear.
	const failure = isError ? (
		<WatchFailure
			lastCheckedAt={data?.checkedAt}
			retrying={isFetching}
			onRetry={() => void refetch()}
		/>
	) : null;
	const watch = data?.watch;
	const pending = watch ? pendingAlert(journey.id, watch.checks) : null;
	if (!watch || !pending) return failure;
	const { risk, reopened } = pending;
	const { better } = watch;
	const station = risk.elevator?.stationName ?? journey.from.name;
	const headline =
		risk.elevator?.state === "out_of_service"
			? `The ${station} elevator is out of service, and you reach it at ${formatTime(risk.at)}.`
			: `The ${station} elevator is now ${riskWord(risk)} at ${formatTime(risk.at)}.`;

	return (
		<>
			{failure}
			<section
				aria-label="Mira's alert"
				className="ui-dusk rounded-panel p-5 shadow-lg"
			>
				{reopened && (
					<p
						role="alert"
						className="text-dusk-accent mb-3 text-[0.9375rem] font-semibold"
					>
						Conditions got worse since you kept your plan.
					</p>
				)}
				<div className="flex items-center justify-between gap-2">
					<p className="text-dusk-muted inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[0.8125rem] font-semibold">
						<ClockIcon aria-hidden className="size-4" />
						Leaves {formatTime(journey.departAt)} · {journey.from.name}
					</p>
					<button
						type="button"
						aria-expanded={why}
						aria-controls={whyId}
						onClick={() => setWhy((open) => !open)}
						className="pressable text-dusk-accent min-h-11 px-2 text-[0.9375rem] font-semibold"
					>
						{why ? "Hide" : "Why?"}
					</button>
				</div>
				<p className="mt-3 text-[1.25rem] leading-7 font-semibold">
					{headline}{" "}
					{better
						? `Take ${routeName(better.route)} instead?`
						: "No other step-free route avoids it yet."}
				</p>
				<div
					id={whyId}
					hidden={!why}
					className="text-dusk-muted mt-3 space-y-2 border-t border-white/15 pt-3 text-[0.9375rem] leading-6"
				>
					<p>
						Expected when you reach it, at {formatTime(risk.at)}:{" "}
						{riskWord(risk)}
						{risk.median !== null &&
							` · ${formatPercent(risk.median)} estimated availability`}
						. This is an estimate, not a guarantee.
					</p>
					<Link
						to="/forecast/$elevatorId"
						params={{ elevatorId: risk.elevatorId }}
						search={{ at: risk.at }}
						className="text-dusk-accent inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline"
					>
						Forecast details
					</Link>
				</div>
				<div className="mt-4 grid grid-cols-[2fr_3fr] gap-2">
					<button
						type="button"
						onClick={() => {
							keepPlan(journey.id, watch.checks);
							refresh();
						}}
						className={cn(
							buttonVariants({ variant: "outline" }),
							"text-dusk-ink border-white/15 bg-white/10 hover:bg-white/15",
						)}
					>
						Keep plan
					</button>
					<Link
						to="/journeys/$journeyId/recommendation"
						params={{ journeyId: journey.id }}
						className={buttonVariants({ variant: "default" })}
					>
						Show me
					</Link>
				</div>
			</section>
		</>
	);
}
