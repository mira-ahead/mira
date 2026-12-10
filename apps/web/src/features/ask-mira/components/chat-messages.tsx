import { cn } from "@mira/ui/lib/utils";
import { CaretDownIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { Streamdown } from "streamdown";

import { MiraAvatar } from "@/components/brand/mira-avatar";

export function UserMessage({ text }: { text: string }) {
	return (
		<div className="flex justify-end">
			<span className="sr-only">You said:</span>
			<p className="ui-dusk max-w-[82%] rounded-[22px] rounded-br-[6px] px-4 py-3 text-[1rem] leading-6 whitespace-pre-wrap">
				{text}
			</p>
		</div>
	);
}

export function AssistantMessage({
	children,
	isStreaming = false,
	verdict,
}: {
	children: string;
	isStreaming?: boolean;
	/** The structured answer: shown first, with the prose kept behind "Why?". */
	verdict?: ReactNode;
}) {
	const explanation = children && (
		<div
			className={cn(
				"ui-card w-fit max-w-full rounded-[22px] rounded-tl-[6px] px-4 py-3 text-[1rem] leading-6",
				verdict && "mt-2 rounded-tl-[22px]",
			)}
		>
			<Streamdown isAnimating={isStreaming}>{children}</Streamdown>
		</div>
	);
	return (
		<div className="flex gap-2.5">
			<MiraAvatar className="mt-0.5 size-9" />
			<div className="min-w-0 flex-1">
				<span className="sr-only">Mira said:</span>
				{verdict ? (
					<>
						{verdict}
						{explanation && (
							// Native disclosure: Enter and Space toggle it, and it is announced as expandable.
							<details className="group mt-1">
								<summary className="text-primary flex min-h-11 w-fit cursor-pointer list-none items-center gap-1 text-[0.9375rem] font-semibold [&::-webkit-details-marker]:hidden">
									Why?
									<CaretDownIcon
										aria-hidden
										weight="bold"
										className="size-4 transition-transform group-open:rotate-180"
									/>
								</summary>
								{explanation}
							</details>
						)}
					</>
				) : (
					explanation
				)}
			</div>
		</div>
	);
}

export function TypingIndicator() {
	return (
		<div className="flex items-center gap-2.5">
			<MiraAvatar className="size-9" />
			<span className="border-border/70 bg-surface shadow-soft flex gap-1 rounded-full border px-4 py-3">
				{[0, 120, 240].map((delay) => (
					<span
						key={delay}
						className="bg-muted-foreground/60 size-1.5 animate-bounce rounded-full"
						style={{ animationDelay: `${delay}ms` }}
					/>
				))}
			</span>
		</div>
	);
}
