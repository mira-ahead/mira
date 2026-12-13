import { ToggleGroup, ToggleGroupItem } from "@mira/ui/components/toggle-group";
import { cn } from "@mira/ui/lib/utils";
import { nextDay } from "../paris-time";
import type { Schedule } from "../route-search";

export function WhenControls({
	mode,
	date,
	time,
	today,
	setMode,
	setDate,
	setTime,
}: Schedule & {
	today: string;
	setMode: (mode: Schedule["mode"]) => void;
	setDate: (date: string) => void;
	setTime: (time: string) => void;
}) {
	const tomorrow = nextDay(today);
	return (
		<div className="space-y-3 px-4">
			<ToggleGroup
				value={[mode]}
				onValueChange={([value]) => value && setMode(value as typeof mode)}
				aria-label="Time type"
				className="w-full"
			>
				<ToggleGroupItem value="departAt" className="h-11">
					Depart at
				</ToggleGroupItem>
				<ToggleGroupItem value="arriveBy" className="h-11">
					Arrive by
				</ToggleGroupItem>
			</ToggleGroup>
			<div className="flex flex-wrap gap-2">
				{(
					[
						["Today", today],
						["Tomorrow", tomorrow],
					] as const
				).map(([label, day]) => (
					<button
						key={label}
						type="button"
						aria-pressed={date === day}
						onClick={() => setDate(day)}
						className={cn(
							"text-caption h-12 min-w-20 flex-1 rounded-full border font-semibold",
							date === day ? "ui-dark" : "btn-outline",
						)}
					>
						{label}
					</button>
				))}
				<label className="ui-card focus-within:border-foreground/30 flex h-12 min-w-32 flex-1 items-center gap-2 rounded-full px-2">
					<span className="sr-only">Time</span>
					<input
						type="time"
						required
						value={time ?? ""}
						onChange={(event) => setTime(event.target.value)}
						className="text-body tabular min-w-0 flex-1 bg-transparent font-semibold outline-none"
					/>
				</label>
			</div>
		</div>
	);
}
