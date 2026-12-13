import { cn } from "@mira/ui/lib/utils";
import { BellIcon, BellRingingIcon } from "@phosphor-icons/react";
import type { Route } from "../journeys/alert-rule";
import type { SavedJourney } from "../journeys/store";
import { elevatorDependencies } from "../routes/dependencies";
import { disable, enable, useMonitor } from "./monitor";

export function AlertControl({ journey }: { journey: SavedJourney }) {
	const state = useMonitor(journey.id);
	const deps = elevatorDependencies(journey.route as Route);
	if (
		Date.parse(journey.arriveAt) <= Date.now() ||
		(deps.verified && !deps.elevatorIds.length)
	)
		return null;
	if (!deps.verified)
		return (
			<p className="text-caption text-muted-foreground mt-3">
				Alerts unavailable until the required elevators are known.
			</p>
		);
	const active = !!state?.active;
	// Move the switch immediately; aria-checked only follows a confirmed registration.
	const shown = state?.busy ? state.target === "on" : active;
	const Icon = shown ? BellRingingIcon : BellIcon;
	return (
		<div className="border-border mt-3 border-t pt-1">
			<button
				type="button"
				role="switch"
				aria-checked={active}
				aria-busy={state?.busy}
				disabled={state?.busy}
				aria-label={`Disruption alerts for ${journey.to.name}`}
				className="pressable flex min-h-12 w-full items-center gap-2 text-left text-[15px] font-semibold"
				onClick={() =>
					active || state?.pending ? disable(journey.id) : enable(journey)
				}
			>
				<Icon
					aria-hidden
					className="size-5 shrink-0"
					weight={shown ? "fill" : "regular"}
				/>
				<span className="flex-1">
					{state?.busy
						? state.target === "off"
							? "Turning off alerts…"
							: "Turning on alerts…"
						: state?.pending
							? "Turn off alerts"
							: active
								? "Journey alerts enabled"
								: "Notify me of disruptions"}
				</span>
				<span
					aria-hidden
					className={cn(
						"flex h-6 w-11 shrink-0 rounded-full p-0.5",
						shown ? "bg-foreground justify-end" : "bg-muted-foreground",
						state?.busy && "opacity-60",
					)}
				>
					<span className="size-5 rounded-full bg-white" />
				</span>
			</button>
			<p role="status" className="text-caption text-muted-foreground">
				{state?.message ??
					(active
						? "From 6 hours before departure until arrival. Reports update a few times a day."
						: "")}
			</p>
		</div>
	);
}
