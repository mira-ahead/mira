import { ArrowUpIcon, WarningCircleIcon } from "@phosphor-icons/react";

import { MiraAvatar } from "@/components/brand/mira-avatar";
import type { JourneyAttachment } from "../journey-context";

export function JourneyCheckIntro({
	chip,
	question,
	onSend,
}: {
	chip: Extract<JourneyAttachment, { status: "attached" }>["chip"];
	question: string;
	onSend: () => void;
}) {
	return (
		<section
			aria-label="Check this journey"
			className="flex flex-col items-center gap-4 pt-2 text-center"
		>
			<MiraAvatar className="border-primary/40 size-16 border-2 p-1" />
			<div className="flex flex-col gap-1">
				<h2 className="font-display text-[1.625rem] leading-8">
					Check this journey
				</h2>
				<p className="text-body text-muted-foreground">
					Mira will look at the elevators on your saved plan.
				</p>
			</div>
			<div className="ui-card w-full rounded-[20px] p-4 text-left">
				<p className="text-caption text-muted-foreground font-semibold">
					Your journey
				</p>
				<p className="font-display text-heading mt-0.5">{chip.title}</p>
				<p className="text-body text-muted-foreground">{chip.routeLabel}</p>
				{chip.unverified && (
					<p className="text-warning mt-1 flex items-center gap-1 text-[0.8125rem]">
						<WarningCircleIcon aria-hidden className="size-4 shrink-0" />
						Elevators not verified
					</p>
				)}
				<p className="text-caption text-muted-foreground mt-3 font-semibold">
					Ready to send
				</p>
				<p className="mt-0.5 text-[1rem] leading-6">“{question}”</p>
			</div>
			<button
				type="button"
				onClick={onSend}
				className="btn-primary pressable inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-5 text-[1rem] font-semibold"
			>
				Send this question
				<ArrowUpIcon aria-hidden weight="bold" className="size-4" />
			</button>
		</section>
	);
}
