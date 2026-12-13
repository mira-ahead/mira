import { cn } from "@mira/ui/lib/utils";
import type { ReactNode } from "react";

import { MiraAvatar } from "@/components/brand/mira-avatar";

export function SkyHero({
	title,
	trailing,
	className,
	compact = false,
}: {
	title: ReactNode;
	trailing?: ReactNode;
	className?: string;
	compact?: boolean;
}) {
	return (
		<header
			className={cn(
				"relative overflow-x-clip bg-[linear-gradient(180deg,#f6854f_0%,#f9a274_34%,#fccfb0_66%,var(--background)_100%)] pt-[max(12px,env(safe-area-inset-top))]",
				className,
			)}
		>
			<div className="flex h-12 items-center justify-end px-4">{trailing}</div>
			<div className={cn("relative px-5", compact ? "pt-1 pb-10" : "pt-5")}>
				<h1
					className={cn(
						"font-display",
						compact
							? "max-w-[calc(100%-5.25rem)] text-[1.875rem] leading-tight"
							: "max-w-[calc(100%-8rem)] text-[2.25rem] leading-[2.375rem]",
					)}
				>
					{title}
				</h1>
				<MiraAvatar
					className={cn(
						"border-surface/70 absolute top-2 right-3 border-4 shadow-[0_10px_24px_-12px_rgb(180_70_20/0.45)]",
						compact ? "size-[4.75rem]" : "size-[7.25rem]",
					)}
				/>
			</div>
		</header>
	);
}
