import type { UIMessage } from "ai";

export type ReviewVerdict = "keep" | "review_alternative" | "uncertain";

export type Evidence = {
	tone: "ok" | "risk" | "unknown";
	text: string;
};

export type ReviewCard = {
	verdict: ReviewVerdict;
	title: string;
	/** One line on what Mira recommends or could not verify. */
	detail: string;
	/** Short facts, the most important first. */
	chips: string[];
	/** What the verdict rests on, one line per elevator or gap. */
	evidence: Evidence[];
	alternative?: { routeId: string; departAt: string };
};

export type ReviewContext = {
	/** The route of the saved journey, to say what an alternative replaces. */
	currentRoute?: string;
};

const TITLES: Record<ReviewVerdict, string> = {
	keep: "Keep this journey",
	review_alternative: "View an alternative",
	uncertain: "Needs verification",
};

const MAX_EVIDENCE = 3;

// Plain-language account of what Mira could not verify, by reason code.
const UNVERIFIED: Record<string, string> = {
	dependencies_unverified: "which elevators this route depends on",
	missing_report: "a recent status report for an elevator",
	stale_report: "an elevator report that is over a day old",
	missing_forecast: "a forecast for when you reach an elevator",
	stale_forecast: "a forecast that is over a day old",
	contradictory_evidence: "elevator reports that contradict each other",
	passage_time_unknown: "when you reach an elevator",
	journey_context_incomplete: "the details of your saved journey",
	route_search_unavailable: "a route search for alternatives",
	no_verified_alternative: "an alternative that is better and verified",
	review_unavailable: "the review itself, which could not run",
	journey_over: "anything, because this journey is already over",
};

const FORECASTS: Record<string, string> = {
	likely_available: "likely available",
	uncertain: "uncertain",
	unavailable: "likely unavailable",
};

// What the review tool may return, read defensively: nothing is trusted until checked.
type Raw = {
	outcome?: unknown;
	plan?: unknown;
	elevators?: unknown;
	alternative?: unknown;
	uncertainty?: unknown;
	error?: unknown;
	id?: unknown;
	label?: unknown;
	departAt?: unknown;
	arriveAtParis?: unknown;
	departShiftMinutes?: unknown;
	arriveShiftMinutes?: unknown;
	durationMinutes?: unknown;
	avoidsAtRiskElevators?: unknown;
	station?: unknown;
	passageAtParis?: unknown;
	state?: unknown;
	forecast?: unknown;
	atRisk?: unknown;
	issues?: unknown;
};

const isRecord = (value: unknown): value is Raw =>
	typeof value === "object" && value !== null;

const isNonEmpty = (value: unknown): value is string =>
	typeof value === "string" && value.length > 0;

const plural = (count: number, word: string) =>
	`${count} ${word}${count === 1 ? "" : "s"}`;

const shift = (minutes: number) =>
	`${Math.abs(minutes)} min ${minutes < 0 ? "earlier" : "later"}`;

const finiteInt = (value: unknown) =>
	typeof value === "number" && Number.isFinite(value)
		? Math.round(value)
		: null;

const list = (value: unknown): Raw[] =>
	Array.isArray(value) ? value.filter(isRecord) : [];

const planElevators = (output: Raw) =>
	list(isRecord(output.plan) ? output.plan.elevators : undefined);

const stationOf = (elevator: Raw) =>
	isNonEmpty(elevator.station) ? elevator.station : "An elevator";

const atTime = (elevator: Raw) =>
	isNonEmpty(elevator.passageAtParis) ? ` at ${elevator.passageAtParis}` : "";

const hasIssue = (elevator: Raw, issue: string) =>
	Array.isArray(elevator.issues) && elevator.issues.includes(issue);

/**
 * How an elevator looks at the time you pass, in words: the forecast when there is one.
 * Without it, the latest status report says what it can, and the forecast gap is named.
 */
const statusOf = (elevator: Raw) => {
	if (isNonEmpty(elevator.forecast) && FORECASTS[elevator.forecast]) {
		return FORECASTS[elevator.forecast];
	}
	if (elevator.state === "out_of_service") {
		return hasIssue(elevator, "stale_report") ||
			hasIssue(elevator, "missing_report")
			? "reported out of service over a day ago, forecast unavailable"
			: "reported out of service, forecast unavailable";
	}
	if (
		elevator.state === "working" &&
		!hasIssue(elevator, "stale_report") &&
		!hasIssue(elevator, "missing_report")
	) {
		return "reported working, forecast unavailable";
	}
	return "no recent status report";
};

const toneOf = (elevator: Raw): Evidence["tone"] => {
	if (elevator.atRisk === true) return "risk";
	const issues = Array.isArray(elevator.issues) ? elevator.issues.length : 0;
	return issues === 0 && elevator.forecast === "likely_available"
		? "ok"
		: "unknown";
};

const elevatorEvidence = (elevator: Raw, prefix = ""): Evidence => ({
	tone: toneOf(elevator),
	text: `${prefix}${stationOf(elevator)} · ${statusOf(elevator)}${atTime(elevator)}`,
});

const keepCard = (output: Raw): Omit<ReviewCard, "verdict" | "title"> => {
	const elevators = planElevators(output);
	return {
		detail:
			elevators.length > 0
				? `The ${plural(elevators.length, "elevator")} on your route look available at the time you pass.`
				: "Nothing on your route looks at risk.",
		chips:
			elevators.length > 0
				? [
						`${plural(elevators.length, "elevator")} checked`,
						"All look available",
					]
				: [],
		evidence: elevators.slice(0, MAX_EVIDENCE).map((e) => elevatorEvidence(e)),
	};
};

const arrivalChip = (alternative: Raw) => {
	const arrive = finiteInt(alternative.arriveShiftMinutes);
	const at = isNonEmpty(alternative.arriveAtParis)
		? alternative.arriveAtParis
		: null;
	if (arrive === 0) return at ? `Same arrival, ${at}` : "Same arrival";
	if (arrive === null) return at ? `Arrive ${at}` : null;
	return `Arrive ${at ? `${at}, ` : ""}${shift(arrive)}`;
};

const alternativeCard = (
	output: Raw,
	alternative: Raw,
	{ currentRoute }: ReviewContext,
): Omit<ReviewCard, "verdict" | "title" | "alternative"> => {
	const chips: string[] = [];
	const arrival = arrivalChip(alternative);
	if (arrival) chips.push(arrival);
	const depart = finiteInt(alternative.departShiftMinutes);
	if (depart) chips.push(`Leave ${shift(depart)}`);
	const avoids = finiteInt(alternative.avoidsAtRiskElevators);
	if (alternative.elevators === 0) chips.push("No elevator needed");
	else if (avoids) chips.push(`Avoids ${plural(avoids, "at-risk elevator")}`);
	const duration = finiteInt(alternative.durationMinutes);
	if (duration && duration > 0) chips.push(`${duration} min`);

	const target = isNonEmpty(alternative.label) ? alternative.label : null;
	const detail = target
		? `Take ${target}${currentRoute ? ` instead of ${currentRoute}` : ""}.`
		: "Mira found a route that fits your plan better.";
	return {
		detail,
		chips,
		evidence: planElevators(output)
			.filter((e) => e.atRisk === true)
			.slice(0, MAX_EVIDENCE)
			.map((e) => elevatorEvidence(e, "Avoids ")),
	};
};

const uncertainCard = (output: Raw): Omit<ReviewCard, "verdict" | "title"> => {
	const reasons = [
		...(Array.isArray(output.uncertainty) ? output.uncertainty : []),
		...(isNonEmpty(output.error) ? [output.error] : []),
	]
		.filter((reason): reason is string => typeof reason === "string")
		.map((reason) => UNVERIFIED[reason])
		.filter(isNonEmpty);
	const unique = [...new Set(reasons)].slice(0, 2);
	return {
		detail:
			unique.length > 0
				? `Mira could not verify ${unique.join(" or ")}.`
				: "Mira could not verify enough to recommend keeping or changing this journey.",
		chips: [],
		evidence: planElevators(output)
			.filter((e) => Array.isArray(e.issues) && e.issues.length > 0)
			.slice(0, MAX_EVIDENCE)
			.map((e) => ({ ...elevatorEvidence(e), tone: "unknown" as const })),
	};
};

/** The card for the last finished journey review in this message, or null for plain text. */
export function reviewCard(
	message: UIMessage,
	context: ReviewContext = {},
): ReviewCard | null {
	for (const part of [...message.parts].reverse()) {
		if (part.type !== "tool-review_journey") continue;
		if (!("state" in part) || part.state !== "output-available") continue;
		const { output } = part as { output?: unknown };
		if (!isRecord(output)) continue;
		const { outcome } = output;
		if (outcome === "keep") {
			return { verdict: "keep", title: TITLES.keep, ...keepCard(output) };
		}
		if (outcome === "uncertain") {
			return {
				verdict: "uncertain",
				title: TITLES.uncertain,
				...uncertainCard(output),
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
			...alternativeCard(output, alternative, context),
			alternative: { routeId: id, departAt },
		};
	}
	return null;
}
