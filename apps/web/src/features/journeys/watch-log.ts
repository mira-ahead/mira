import type { Elevator } from "../elevators/api/get-elevators";
import {
	ELEVATOR_STATES,
	ELEVATOR_STATES_WORST_FIRST,
} from "../elevators/constants";

import type { SavedJourney } from "./store";

export type WatchLogEntry = {
	kind: "planned" | "check" | "watching" | "departure";
	at: string;
	title: string;
	detail: string;
};

type Report = Pick<Elevator, "state" | "reportedAt">;

const plural = (n: number) => `${n} elevator${n === 1 ? "" : "s"}`;

/**
 * What Mira did for a journey, oldest first. Derived from the saved journey and
 * the latest report of each elevator on its route.
 */
// ponytail: only the latest report per elevator is known, so older checks are not listed; keep a check history on the device if they must be.
export function watchLog(
	journey: Pick<SavedJourney, "savedAt" | "departAt" | "from">,
	reports: Report[],
	now: Date,
	elevatorFree = false,
): WatchLogEntry[] {
	const log: WatchLogEntry[] = [
		{
			kind: "planned",
			at: journey.savedAt,
			title: "Planned",
			detail: reports.length
				? `Mira started watching ${plural(reports.length)}`
				: elevatorFree
					? "Step-free, no elevator on the way"
					: "Step-free, but Mira can't verify the elevators on this route",
		},
	];

	// One check per report time after the journey was saved.
	const byTime = new Map<number, Report[]>();
	for (const report of reports) {
		const time = Date.parse(report.reportedAt);
		if (time < Date.parse(journey.savedAt)) continue;
		byTime.set(time, [...(byTime.get(time) ?? []), report]);
	}
	for (const [time, checked] of [...byTime].sort(([a], [b]) => a - b)) {
		log.push({
			kind: "check",
			at: new Date(time).toISOString(),
			title: "Status report checked",
			// Worst first, e.g. "1 No recent data · 2 Working".
			detail: ELEVATOR_STATES_WORST_FIRST.flatMap((state) => {
				const n = checked.filter((r) => r.state === state).length;
				return n ? [`${n} ${ELEVATOR_STATES[state].label}`] : [];
			}).join(" · "),
		});
	}

	if (reports.length && now.getTime() < Date.parse(journey.departAt)) {
		log.push({
			kind: "watching",
			at: now.toISOString(),
			title: "Watching now",
			detail: `Mira checks each new report on ${plural(reports.length)} until you leave`,
		});
	}

	log.push({
		kind: "departure",
		at: journey.departAt,
		title: "Scheduled departure",
		detail: `Leave ${journey.from.name}`,
	});
	return log;
}
