import type { PlaceChoice } from "./components/place-search";
import { parisInstant, parisNow } from "./paris-time";

export type Schedule = {
	mode: "departAt" | "arriveBy";
	date: string;
	time: string | null;
};

export type JourneyPlan = Schedule & {
	from: PlaceChoice | null;
	to: PlaceChoice | null;
};

export function routeSearch({ from, to, date, time, mode }: JourneyPlan) {
	const at = parisInstant(date, time ?? parisNow().time);
	if (from && from.id === to?.id)
		return { reason: "Start and destination are the same." };
	if (!at) return { reason: "Pick a time." };
	// The current minute is still bookable.
	if (at.getTime() < Date.now() - 60_000)
		return { reason: "This time has passed. Pick a later time or Tomorrow." };
	if (!from || !to) return {};
	return {
		search: {
			from: from.id,
			fromName: from.name,
			to: to.id,
			toName: to.name,
			...(mode === "departAt"
				? { departAt: at.toISOString() }
				: { arriveBy: at.toISOString() }),
		},
	};
}
