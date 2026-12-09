import { cn } from "@mira/ui/lib/utils";
import {
	ArrowRightIcon,
	CheckCircleIcon,
	QuestionIcon,
	SwapIcon,
} from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";

import type { ReviewCard, ReviewVerdict } from "../review-card";

const STYLES: Record<
	ReviewVerdict,
	{ tile: string; border: string; Icon: typeof CheckCircleIcon }
> = {
	keep: {
		tile: "bg-success-surface text-success",
		border: "border-success/25",
		Icon: CheckCircleIcon,
	},
	review_alternative: {
		tile: "bg-accent text-accent-foreground",
		border: "border-brand/30",
		Icon: SwapIcon,
	},
	uncertain: {
		tile: "bg-warning-surface text-warning",
		border: "border-warning/30",
		Icon: QuestionIcon,
	},
};

export function JourneyReviewCard({
	card,
	journeyId,
}: {
	card: ReviewCard;
	journeyId?: string;
}) {
	const { tile, border, Icon } = STYLES[card.verdict];
	const { alternative } = card;
	return (
		<section
			aria-label={`Recommendation: ${card.title}`}
			className={cn(
				"bg-surface shadow-soft mt-2 flex w-full max-w-[22rem] flex-col gap-3 rounded-[20px] border p-4",
				border,
			)}
		>
			<div className="flex items-start gap-3">
				<span
					aria-hidden
					className={cn(
						"flex size-10 shrink-0 items-center justify-center rounded-xl",
						tile,
					)}
				>
					<Icon weight="bold" className="size-5" />
				</span>
				<div className="min-w-0">
					<h3 className="font-display text-heading text-foreground">
						{card.title}
					</h3>
					<p className="text-body text-muted-foreground mt-1">{card.detail}</p>
				</div>
			</div>
			{alternative && journeyId && (
				<Link
					to="/journeys/$journeyId/recommendation"
					params={{ journeyId }}
					search={{
						alternative: alternative.routeId,
						departAt: alternative.departAt,
					}}
					className="btn-primary pressable inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-[0.9375rem] font-semibold"
				>
					Compare routes
					<ArrowRightIcon aria-hidden weight="bold" className="size-4" />
				</Link>
			)}
		</section>
	);
}
