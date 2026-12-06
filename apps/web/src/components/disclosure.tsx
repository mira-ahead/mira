import { cn } from "@mira/ui/lib/utils";
import { CaretDownIcon } from "@phosphor-icons/react";
import { type ReactNode, useId, useState } from "react";

export function Disclosure({
	title,
	summary,
	children,
}: {
	title: ReactNode;
	summary?: ReactNode;
	children: ReactNode;
}) {
	const [open, setOpen] = useState(false);
	const id = useId();
	return (
		<section className="ui-card rounded-panel mb-3 overflow-hidden">
			<h2>
				<button
					type="button"
					aria-expanded={open}
					aria-controls={id}
					onClick={() => setOpen((value) => !value)}
					className="pressable hover:bg-surface flex min-h-16 w-full items-center gap-3 px-4 text-left"
				>
					<span className="min-w-0 flex-1">
						<span className="block text-base font-semibold tracking-[-0.01em]">
							{title}
						</span>
						{summary && (
							<span className="text-caption text-muted-foreground block">
								{summary}
							</span>
						)}
					</span>
					<CaretDownIcon
						aria-hidden
						className={cn(
							"text-muted-foreground size-5 shrink-0 transition-transform duration-200",
							open && "rotate-180",
						)}
					/>
				</button>
			</h2>
			<div id={id} hidden={!open} className="border-border/60 border-t py-4">
				{children}
			</div>
		</section>
	);
}
