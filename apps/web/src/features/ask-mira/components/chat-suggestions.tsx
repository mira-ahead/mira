import {
	CaretRightIcon,
	ElevatorIcon,
	type Icon,
	ShuffleIcon,
	WheelchairIcon,
} from "@phosphor-icons/react";

import { MiraAvatar } from "@/components/brand/mira-avatar";

const SUGGESTIONS: readonly { label: string; Icon: Icon }[] = [
	{ label: "Should I switch to another route?", Icon: ShuffleIcon },
	{ label: "Why is an elevator uncertain?", Icon: ElevatorIcon },
	{ label: "What if the elevator is unavailable?", Icon: WheelchairIcon },
];

export function ChatSuggestions({
	onPick,
}: {
	onPick: (text: string) => void;
}) {
	return (
		<div className="space-y-5">
			<div className="flex flex-col items-center gap-4 px-2 pb-1 text-center">
				<MiraAvatar className="border-primary/40 size-[88px] border-2 p-1" />
				<h2 className="font-display max-w-[22rem] text-[1.875rem] leading-[2.125rem]">
					How can I help you today?
				</h2>
			</div>
			<ul className="space-y-2.5">
				{SUGGESTIONS.map(({ label, Icon }) => (
					<li key={label}>
						<button
							type="button"
							onClick={() => onPick(label)}
							className="pressable ui-card flex min-h-16 w-full items-center gap-4 rounded-[18px] px-4 py-2 text-left text-[1rem] font-semibold hover:bg-white"
						>
							<Icon size={22} className="text-primary shrink-0" aria-hidden />
							<span className="min-w-0 flex-1">{label}</span>
							<CaretRightIcon
								className="text-muted-foreground size-4 shrink-0"
								aria-hidden
							/>
						</button>
					</li>
				))}
			</ul>
		</div>
	);
}
