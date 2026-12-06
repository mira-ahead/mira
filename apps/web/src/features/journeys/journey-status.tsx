import { CheckCircleIcon } from "@phosphor-icons/react";
import { useReducer } from "react";

import { JourneyAlert } from "./journey-alert";
import type { SavedJourney } from "./store";
import { pendingAlert, useJourneyWatch } from "./watch";

export function WatchHeadline({ journey }: { journey: SavedJourney }) {
	const { data, isPending, isError } = useJourneyWatch(journey);
	const [, refresh] = useReducer((n: number) => n + 1, 0);
	const alert = data?.watch
		? pendingAlert(journey.id, data.watch.checks)
		: null;

	return (
		<section aria-label="Journey status" className="space-y-3 px-4 pt-5 pb-2">
			{isPending ? (
				<p className="text-caption text-muted-foreground px-1" aria-busy="true">
					Checking your elevators…
				</p>
			) : null}

			<JourneyAlert journey={journey} onKeep={refresh} />

			{data === null ? (
				<p className="text-caption text-muted-foreground px-1">
					This journey is over: Mira no longer watches it.
				</p>
			) : null}

			{data && !isError && !alert ? (
				<p
					className="flex gap-2 px-1 text-[15px] font-semibold"
					aria-live="polite"
				>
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
