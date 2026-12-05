import { cn } from "@mira/ui/lib/utils";
import type { ReactNode } from "react";

import { BackButton } from "./back-button";

export function ScreenHeader({
	title,
	subtitle,
	leading,
	backTo,
	actions,
	className,
}: {
	title: ReactNode;
	subtitle?: ReactNode;
	leading?: ReactNode;
	backTo?: "/journeys" | "/explore" | "/ask" | "/plan";
	actions?: ReactNode;
	className?: string;
}) {
	return (
		<header
			className={cn(
				"bg-background/95 flex min-h-16 shrink-0 items-center gap-2.5 px-3 pt-[env(safe-area-inset-top)] backdrop-blur lg:pt-0",
				className,
			)}
		>
			<div
				className={cn(
					"flex min-w-0 flex-1 items-center gap-2.5 py-2",
					!backTo && "pl-2",
				)}
			>
				{backTo && <BackButton to={backTo} />}
				{leading}
				<div className="min-w-0">
					<h1 className="font-display truncate text-[1.25rem] leading-6">
						{title}
					</h1>
					{subtitle && (
						<div className="text-caption text-muted-foreground truncate">
							{subtitle}
						</div>
					)}
				</div>
			</div>
			{actions && <div className="flex shrink-0 items-center">{actions}</div>}
		</header>
	);
}
