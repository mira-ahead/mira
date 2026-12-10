import { cn } from "@mira/ui/lib/utils";
import {
	ArrowRightIcon,
	CheckCircleIcon,
	WarningCircleIcon,
} from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";

import type { Evidence, ReviewCard, ReviewVerdict } from "../review-card";

const BORDERS: Record<ReviewVerdict, string> = {
	keep: "border-success/25",
	review_alternative: "border-brand/30",
	uncertain: "border-warning/30",
};

const TONES: Record<
	Evidence["tone"],
	{ className: string; Icon: typeof CheckCircleIcon; label: string }
> = {
	ok: { className: "text-success", Icon: CheckCircleIcon, label: "Available" },
	risk: { className: "text-danger", Icon: WarningCircleIcon, label: "At risk" },
	unknown: {
		className: "text-warning",
		Icon: WarningCircleIcon,
		label: "Uncertain",
	},
};

export function JourneyReviewCard({
	card,
	journeyId,
	journeyTitle,
}: {
	card: ReviewCard;
	journeyId?: string;
	journeyTitle?: string;
}) {
	const { alternative } = card;
	return (
		<section
			aria-label={`Recommendation: ${card.title}`}
			className={cn(
				"bg-surface shadow-soft flex w-full max-w-[24rem] flex-col gap-3 rounded-[20px] border p-4",
				BORDERS[card.verdict],
			)}
		>
			<p className="text-caption text-muted-foreground font-semibold">
				Mira's recommendation{journeyTitle ? ` · ${journeyTitle}` : ""}
			</p>
			<div className="min-w-0">
				<h3 className="font-display text-heading text-foreground">
					{card.title}
				</h3>
				<p className="text-body text-muted-foreground mt-1">{card.detail}</p>
			</div>
			{card.chips.length > 0 && (
				<ul className="flex flex-wrap gap-2">
					{card.chips.map((chip, index) => (
						<li
							key={chip}
							className={cn(
								"rounded-full px-3 py-1.5 text-[0.8125rem] font-semibold",
								index === 0
									? "ui-dusk"
									: "bg-secondary text-secondary-foreground",
							)}
						>
							{chip}
						</li>
					))}
				</ul>
			)}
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
			{card.evidence.length > 0 && (
				<ul className="flex flex-col gap-1.5">
					{card.evidence.map(({ tone, text }) => {
						const { className, Icon: ToneIcon, label } = TONES[tone];
						return (
							<li
								key={text}
								className="text-caption text-muted-foreground flex items-start gap-2"
							>
								<ToneIcon
									aria-hidden
									weight="fill"
									className={cn("mt-px size-4 shrink-0", className)}
								/>
								<span className="sr-only">{label}: </span>
								{text}
							</li>
						);
					})}
				</ul>
			)}
		</section>
	);
}
