import type { UIMessage } from "ai";

import { reviewCard } from "./review-card";

export type ReviewedAlternative = { routeId: string; departAt: string };

export const reviewedAlternative = (
	message: UIMessage,
): ReviewedAlternative | null => reviewCard(message)?.alternative ?? null;
