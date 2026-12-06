import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@mira/ui/components/collapsible";
import { cn } from "@mira/ui/lib/utils";
import { CaretDownIcon, InfoIcon } from "@phosphor-icons/react";

import { StatusGlyph } from "@/components/transit/status-glyph";
import {
	ELEVATOR_STATES,
	ELEVATOR_STATES_WORST_FIRST,
} from "@/features/elevators/constants";

import { UserLocationDot } from "./user-location-dot";

export function MapLegend({
	className,
	showUserLocation = false,
}: {
	className?: string;
	showUserLocation?: boolean;
}) {
	return (
		<Collapsible
			className={cn(
				"ui-raised max-w-[17rem] overflow-hidden rounded-[18px] text-xs",
				className,
			)}
		>
			<CollapsibleTrigger className="group pressable text-caption flex min-h-11 w-full items-center gap-1.5 px-3.5 font-semibold">
				<InfoIcon aria-hidden className="text-muted-foreground size-4" />
				Map legend
				<CaretDownIcon
					aria-hidden
					className="ml-auto size-4 transition-transform duration-200 group-data-[panel-open]:rotate-180"
				/>
			</CollapsibleTrigger>
			<CollapsibleContent className="px-3.5 pb-3.5">
				<h2 className="font-semibold">Station elevators</h2>
				<p className="text-muted-foreground">Latest reported status</p>
				<ul className="mt-1">
					{ELEVATOR_STATES_WORST_FIRST.map((state) => (
						<li key={state} className="flex items-center gap-2 py-0.5">
							<span className="flex w-7 justify-center">
								<StatusGlyph state={state} size={14} />
							</span>
							{ELEVATOR_STATES[state].label}
						</li>
					))}
					{showUserLocation && (
						<li className="flex items-center gap-2 py-0.5">
							<span className="flex w-7 justify-center">
								<UserLocationDot />
							</span>
							Your location
						</li>
					)}
				</ul>
			</CollapsibleContent>
		</Collapsible>
	);
}
