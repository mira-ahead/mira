import { cn } from "@mira/ui/lib/utils";

import type { Elevator } from "@/features/elevators/api/get-elevators";

type ElevatorLine = Elevator["lines"][number];
export type LineMode = ElevatorLine["mode"] | "bus";
type Line = Omit<ElevatorLine, "mode"> & { mode: LineMode };

export const MODE_NAMES: Record<LineMode, string> = {
	bus: "Bus",
	metro: "Metro",
	rer: "RER",
	train: "Train",
	tram: "Tram",
};

const MODE_SYMBOLS: Record<LineMode, string> = {
	bus: "BUS",
	metro: "M",
	rer: "RER",
	train: "TRAIN",
	tram: "T",
};

const SIZES = {
	sm: { badge: "h-5 min-w-5 text-[11px]", mode: "h-5 min-w-5 text-[9px]" },
	md: { badge: "h-6 min-w-6 text-[13px]", mode: "h-6 min-w-6 text-[10px]" },
} as const;

function ModeSymbol({
	mode,
	size,
}: {
	mode: LineMode;
	size: keyof typeof SIZES;
}) {
	const symbol = MODE_SYMBOLS[mode];
	return (
		<span
			aria-hidden
			className={cn(
				"border-foreground bg-surface text-foreground inline-flex shrink-0 items-center justify-center rounded-full border-[1.5px] leading-none font-bold",
				SIZES[size].mode,
				symbol.length > 1 && "px-1",
			)}
		>
			{symbol}
		</span>
	);
}

/** Line pictogram in the IDFM convention, with the line's official color. */
export function LineBadge({
	line,
	withMode = false,
	size = "sm",
}: {
	line: Line;
	withMode?: boolean;
	size?: keyof typeof SIZES;
}) {
	const label = `${MODE_NAMES[line.mode]} ${line.code}`;
	const pictogram =
		line.mode === "tram" ? (
			<span
				className={cn(
					"text-foreground inline-flex min-w-7 shrink-0 items-center justify-center border-y-[3px] px-1 font-bold",
					SIZES[size].badge,
				)}
				style={{ borderColor: line.color }}
			>
				{line.code}
			</span>
		) : (
			<span
				className={cn(
					"tabular inline-flex shrink-0 items-center justify-center px-1 font-bold",
					SIZES[size].badge,
					line.mode === "metro" ? "rounded-full" : "rounded-[6px]",
				)}
				style={{ backgroundColor: line.color, color: line.textColor }}
			>
				{line.code}
			</span>
		);

	return (
		<span
			role="img"
			aria-label={label}
			className="inline-flex shrink-0 items-center gap-1"
		>
			{withMode && <ModeSymbol mode={line.mode} size={size} />}
			{pictogram}
		</span>
	);
}
