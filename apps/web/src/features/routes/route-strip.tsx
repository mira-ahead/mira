import { cn } from "@mira/ui/lib/utils";

import { LineBadge } from "@/components/transit/line-badge";
import { StatusGlyph } from "@/components/transit/status-glyph";
import type { Elevator } from "@/features/elevators/api/get-elevators";
import {
	ELEVATOR_STATES,
	ELEVATOR_STATES_WORST_FIRST,
} from "@/features/elevators/constants";
import type { Route } from "./api/get-routes";

type Line = Elevator["lines"][number];

const stateOf = (id: string, elevators: Map<string, Elevator>) =>
	elevators.get(id)?.state ?? "no_recent_data";

// The routes API gives a line code only: take its color from the lines of the route's elevators.
export function routeLines(route: Route, elevators: Map<string, Elevator>) {
	const known = route.elevators.flatMap((id) => elevators.get(id)?.lines ?? []);
	const codes = [
		...new Set(
			route.steps.flatMap((s) => (s.type === "ride" && s.line ? [s.line] : [])),
		),
	];
	return codes.map(
		(code): Line =>
			known.find((line) => line.code === code) ?? {
				id: code,
				mode: "metro",
				code,
				color: "var(--foreground)",
				textColor: "var(--background)",
			},
	);
}

type Item =
	| { kind: "walk" }
	| { kind: "ride"; line: Line }
	| { kind: "elevator"; id: string };

/** Rides in their line color, walks dotted, one dot per elevator. */
export function RouteStrip({
	route,
	elevators,
}: {
	route: Route;
	elevators: Map<string, Elevator>;
}) {
	const lines = routeLines(route, elevators);
	const placed = new Set(
		route.steps.flatMap((s) => (s.elevatorId ? [s.elevatorId] : [])),
	);
	// ponytail: elevators without a step of their own sit next to the ride at their station, by name.
	const at = (station: string) =>
		route.elevators
			.filter(
				(id) => !placed.has(id) && elevators.get(id)?.stationName === station,
			)
			.map((id): Item => {
				placed.add(id);
				return { kind: "elevator", id };
			});
	const items: Item[] = route.steps.flatMap((step): Item[] => {
		if (step.type === "elevator")
			return [{ kind: "elevator", id: step.elevatorId ?? "" }];
		if (step.type === "walk") return [{ kind: "walk" }];
		const line = lines.find((l) => l.code === step.line) ?? lines[0];
		return [
			...at(step.from),
			...(line ? [{ kind: "ride" as const, line }] : []),
			...at(step.to),
		];
	});
	for (const id of route.elevators)
		if (!placed.has(id)) items.push({ kind: "elevator", id });

	return (
		<div
			className="flex h-6 items-center"
			role="img"
			aria-label={`${lines.length} line${lines.length === 1 ? "" : "s"}, ${route.elevators.length} elevator${route.elevators.length === 1 ? "" : "s"}`}
		>
			{items.map((item, i) =>
				item.kind === "walk" ? (
					<span
						key={i}
						className="mx-1 h-0 flex-1 border-t-[2.5px] border-dotted border-[#8f857b]"
					/>
				) : item.kind === "ride" ? (
					<span
						key={i}
						className="relative mx-0.5 flex h-1.5 flex-[2] items-center rounded-full"
						style={{ backgroundColor: item.line.color }}
					>
						<span className="ring-surface absolute left-1.5 rounded-full ring-2">
							<LineBadge line={item.line} />
						</span>
					</span>
				) : (
					<span
						key={i}
						className="ring-surface shrink-0 rounded-full ring-[3px]"
					>
						<StatusGlyph state={stateOf(item.id, elevators)} size={20} />
					</span>
				),
			)}
		</div>
	);
}

/** "No issues detected · Watching 2 elevators", or the worst elevator state. */
export function WatchState({
	route,
	elevators,
	className,
}: {
	route: Route;
	elevators: Map<string, Elevator>;
	className?: string;
}) {
	const count = route.elevators.length;
	if (count === 0)
		return (
			<p className={cn("text-caption text-muted-foreground", className)}>
				No elevator on this route
			</p>
		);
	const states = route.elevators.map((id) => stateOf(id, elevators));
	const worst =
		ELEVATOR_STATES_WORST_FIRST.find((state) => states.includes(state)) ??
		"working";
	const { label, text } = ELEVATOR_STATES[worst];
	return (
		<p className={cn("text-caption flex items-center gap-1.5", className)}>
			<StatusGlyph state={worst} size={18} />
			<span className={cn("font-semibold", text)}>
				{worst === "working" ? "No issues detected" : label}
			</span>
			<span className="text-muted-foreground truncate">
				Watching {count} elevator{count === 1 ? "" : "s"}
			</span>
		</p>
	);
}

export const elevatorMap = (list: Elevator[] | undefined) =>
	new Map((list ?? []).map((elevator) => [elevator.id, elevator]));
