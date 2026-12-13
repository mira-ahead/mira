import { cn } from "@mira/ui/lib/utils";
import type { ReactNode } from "react";

import { MiraAvatar } from "@/components/brand/mira-avatar";

export function SkyHero({
	title,
	trailing,
	className,
	status,
}: {
	title: ReactNode;
	trailing?: ReactNode;
	className?: string;
	status?: string;
}) {
	return (
		<header
			className={cn(
				"relative overflow-x-clip bg-[linear-gradient(180deg,#f6854f_0%,#f9a274_34%,#fccfb0_66%,var(--background)_100%)] pt-[max(12px,env(safe-area-inset-top))]",
				className,
			)}
		>
			<div className="flex h-12 items-center justify-end px-4">{trailing}</div>
			<div className="relative px-5 pt-5">
				<h1
					className={cn(
						"font-display max-w-[calc(100%-8rem)] text-[2.25rem] leading-[2.375rem]",
						status &&
							"max-w-[calc(100%-7.25rem)] text-[clamp(1.875rem,8vw,2.25rem)] leading-tight max-[370px]:max-w-[calc(100%-6rem)]",
					)}
				>
					{title}
				</h1>
				{status && (
					<p
						aria-live="polite"
						className="mt-2 max-w-[calc(100%-7rem)] text-[0.9375rem] leading-5 text-[#593624] max-[370px]:max-w-[calc(100%-5.5rem)]"
					>
						{status}
					</p>
				)}
				<MiraAvatar
					className={cn(
						"border-surface/70 absolute top-2 right-3 size-[7.25rem] border-4 shadow-[0_10px_24px_-12px_rgb(180_70_20/0.45)]",
						status && "max-[370px]:size-[5.75rem]",
					)}
				/>
			</div>
		</header>
	);
}
