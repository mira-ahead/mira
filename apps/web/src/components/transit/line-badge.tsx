import { cn } from "@mira/ui/lib/utils";

import type { Elevator } from "@/features/elevators/api/get-elevators";

type Line = Elevator["lines"][number];

const MODE_NAMES: Record<Line["mode"], string> = {
	metro: "Metro",
	rer: "RER",
	train: "Train",
	tram: "Tram",
};

/** Line pictogram in the IDFM convention, with the line's official color. */
export function LineBadge({ line }: { line: Line }) {
	const label = `${MODE_NAMES[line.mode]} ${line.code}`;
	if (line.mode === "tram") {
		return (
			<span
				role="img"
				aria-label={label}
				className="text-foreground inline-flex h-5 min-w-7 shrink-0 items-center justify-center border-y-[3px] px-1 text-[11px] font-bold"
				style={{ borderColor: line.color }}
			>
				{line.code.toUpperCase()}
			</span>
		);
	}
	return (
		<span
			role="img"
			aria-label={label}
			className={cn(
				"tabular inline-flex h-5 min-w-5 shrink-0 items-center justify-center px-1 text-[11px] font-bold",
				line.mode === "metro" ? "rounded-full" : "rounded-[6px]",
			)}
			style={{ backgroundColor: line.color, color: line.textColor }}
		>
			{line.code}
		</span>
	);
}
