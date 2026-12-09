import type { UIMessage } from "ai";

export type ReviewedAlternative = { routeId: string; departAt: string };

const isNonEmpty = (value: unknown): value is string =>
	typeof value === "string" && value.length > 0;

export function reviewedAlternative(
	message: UIMessage,
): ReviewedAlternative | null {
	for (const part of message.parts) {
		if (part.type !== "tool-review_journey") continue;
		if (!("state" in part) || part.state !== "output-available") continue;
		const { output } = part as { output?: unknown };
		if (typeof output !== "object" || output === null) continue;
		const { outcome, alternative } = output as Record<string, unknown>;
		if (outcome !== "review_alternative") continue;
		if (typeof alternative !== "object" || alternative === null) continue;
		const { id, departAt } = alternative as Record<string, unknown>;
		if (
			isNonEmpty(id) &&
			isNonEmpty(departAt) &&
			!Number.isNaN(Date.parse(departAt))
		) {
			return { routeId: id, departAt };
		}
	}
	return null;
}
