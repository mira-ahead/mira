import { WarningCircleIcon, XIcon } from "@phosphor-icons/react";

import type { JourneyAttachment } from "../journey-context";

export function JourneyChip({
	chip,
	onRemove,
}: {
	chip: Extract<JourneyAttachment, { status: "attached" }>["chip"];
	onRemove: () => void;
}) {
	return (
		<div className="mb-2 flex">
			<div className="border-border bg-surface flex max-w-full items-center gap-1 rounded-full border py-1 pr-1 pl-3.5 text-[0.8125rem]">
				<span className="min-w-0">
					<span className="sr-only">Journey attached: </span>
					<span className="block truncate font-semibold">
						{chip.title} · {chip.routeLabel}
					</span>
					{chip.unverified && (
						<span className="text-warning flex items-center gap-1 text-[0.75rem]">
							<WarningCircleIcon aria-hidden className="size-3.5 shrink-0" />
							Elevators not verified
						</span>
					)}
				</span>
				<button
					type="button"
					onClick={onRemove}
					aria-label={`Remove journey ${chip.title} from this conversation`}
					className="pressable text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-full"
				>
					<XIcon aria-hidden weight="bold" className="size-3.5" />
				</button>
			</div>
		</div>
	);
}
