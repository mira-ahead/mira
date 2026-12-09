import type { UIMessage } from "ai";

export type ReviewVerdict = "keep" | "review_alternative" | "uncertain";

export type ReviewCard = {
	verdict: ReviewVerdict;
	title: string;
	detail: string;
	alternative?: { routeId: string; departAt: string };
};

const TITLES: Record<ReviewVerdict, string> = {
	keep: "Keep this journey",
	review_alternative: "View an alternative",
	uncertain: "Needs verification",
};

// Plain-language account of what Mira could not verify, by reason code.
const UNVERIFIED: Record<string, string> = {
	dependencies_unverified: "which elevators this route depends on",
	missing_report: "a recent report for an elevator",
	stale_report: "an elevator report that is over a day old",
	missing_forecast: "a forecast for an elevator",
	stale_forecast: "a forecast that is over a day old",
	contradictory_evidence: "elevator reports that contradict each other",
	passage_time_unknown: "when you reach an elevator",
	journey_context_incomplete: "the details of your saved journey",
	route_search_unavailable: "a route search for alternatives",
	no_verified_alternative: "an alternative that is better and verified",
	review_unavailable: "the review itself, which could not run",
	journey_over: "anything, because this journey is already over",
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null;

const isNonEmpty = (value: unknown): value is string =>
	typeof value === "string" && value.length > 0;

const plural = (count: number, word: string) =>
	`${count} ${word}${count === 1 ? "" : "s"}`;

const shift = (minutes: number, early: string, late: string) =>
	`${minutes < 0 ? early : late} ${plural(Math.abs(minutes), "min")}`;

const finiteInt = (value: unknown) =>
	typeof value === "number" && Number.isFinite(value) ? Math.round(value) : null;

const keepDetail = (output: Record<string, unknown>) => {
	const plan = isRecord(output.plan) ? output.plan : {};
	const count = Array.isArray(plan.elevators) ? plan.elevators.length : 0;
	return count > 0
		? `The ${plural(count, "elevator")} on your route look available at the time you pass.`
		: "Nothing on your route looks at risk.";
};

const alternativeDetail = (alternative: Record<string, unknown>) => {
	const parts: string[] = [];
	const depart = finiteInt(alternative.departShiftMinutes);
	if (depart !== null && depart !== 0) {
		parts.push(`Leaves ${shift(depart, "earlier", "later")}`);
	}
	const arrive = finiteInt(alternative.arriveShiftMinutes);
	if (arrive !== null && arrive !== 0) {
		parts.push(`arrives ${shift(arrive, "earlier", "later")}`);
	}
	const duration = finiteInt(alternative.durationMinutes);
	if (duration !== null && duration > 0) parts.push(`takes ${duration} min`);
	const avoids = finiteInt(alternative.avoidsAtRiskElevators);
	if (avoids !== null && avoids > 0) {
		parts.push(`avoids ${plural(avoids, "at-risk elevator")}`);
	}
	if (parts.length === 0) return "Mira found a route that fits your plan better.";
	const [first = "", ...rest] = parts;
	return `${[first, ...rest].join(", ")}.`;
};

const uncertainDetail = (output: Record<string, unknown>) => {
	const reasons = [
		...(Array.isArray(output.uncertainty) ? output.uncertainty : []),
		...(isNonEmpty(output.error) ? [output.error] : []),
	]
		.filter((reason): reason is string => typeof reason === "string")
		.map((reason) => UNVERIFIED[reason])
		.filter(isNonEmpty);
	const unique = [...new Set(reasons)].slice(0, 2);
	return unique.length > 0
		? `Mira could not verify ${unique.join(" or ")}.`
		: "Mira could not verify enough to recommend keeping or changing this journey.";
};

/** The card for a finished journey review in this message, or null for plain text. */
export function reviewCard(message: UIMessage): ReviewCard | null {
	for (const part of message.parts) {
		if (part.type !== "tool-review_journey") continue;
		if (!("state" in part) || part.state !== "output-available") continue;
		const { output } = part as { output?: unknown };
		if (!isRecord(output)) continue;
		const { outcome } = output;
		if (outcome === "keep") {
			return { verdict: "keep", title: TITLES.keep, detail: keepDetail(output) };
		}
		if (outcome === "uncertain") {
			return {
				verdict: "uncertain",
				title: TITLES.uncertain,
				detail: uncertainDetail(output),
			};
		}
		if (outcome !== "review_alternative") continue;
		const { alternative } = output;
		if (!isRecord(alternative)) continue;
		const { id, departAt } = alternative;
		if (!isNonEmpty(id) || !isNonEmpty(departAt)) continue;
		if (Number.isNaN(Date.parse(departAt))) continue;
		return {
			verdict: "review_alternative",
			title: TITLES.review_alternative,
			detail: alternativeDetail(alternative),
			alternative: { routeId: id, departAt },
		};
	}
	return null;
}
