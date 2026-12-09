import { cn } from "@mira/ui/lib/utils";

import { LineBadge } from "@/components/transit/line-badge";
import { StatusGlyph } from "@/components/transit/status-glyph";
import type { Elevator } from "@/features/elevators/api/get-elevators";
import { ELEVATOR_STATES } from "@/features/elevators/constants";
import type { Route } from "./api/get-routes";
import { elevatorDependencies } from "./dependencies";
import { NO_ELEVATOR_NEEDED, routeStatus } from "./route-status";

type Line = Parameters<typeof LineBadge>[0]["line"];

const stateOf = (id: string, elevators: Map<string, Elevator>) =>
	elevators.get(id)?.state ?? "no_recent_data";

// The routes API gives a line code only: take its color from the lines of the route's elevators.
export function routeLines(route: Route, elevators: Map<string, Elevator>) {
	const known = route.elevators.flatMap((id) => elevators.get(id)?.lines ?? []);
	const rides = new Map(
		route.steps.flatMap((s) =>
			s.type === "ride" && s.line ? [[s.line, s.mode] as const] : [],
		),
	);
	return [...rides].map(
		([code, mode]): Line =>
			known.find(
				(line) => line.code === code && (!mode || line.mode === mode),
			) ?? {
				id: code,
				mode: mode ?? "metro",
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

/** Rides in their line color, walks dotted, one dot per verified elevator. */
export function RouteStrip({
	route,
	elevators,
}: {
	route: Route;
	elevators: Map<string, Elevator>;
}) {
	const lines = routeLines(route, elevators);
	const dependencies = elevatorDependencies(route);
	const elevatorIds = dependencies.verified ? dependencies.elevatorIds : [];
	const placed = new Set(
		route.steps.flatMap((s) => (s.elevatorId ? [s.elevatorId] : [])),
	);
	// ponytail: elevators without a step of their own sit next to the ride at their station, by name.
	const at = (station: string) =>
		elevatorIds
			.filter(
				(id) => !placed.has(id) && elevators.get(id)?.stationName === station,
			)
			.map((id): Item => {
				placed.add(id);
				return { kind: "elevator", id };
			});
	const items: Item[] = route.steps.flatMap((step): Item[] => {
		if (step.type === "elevator")
			return dependencies.verified
				? [{ kind: "elevator", id: step.elevatorId ?? "" }]
				: [];
		if (step.type === "walk") return [{ kind: "walk" }];
		const line = lines.find((l) => l.code === step.line) ?? lines[0];
		return [
			...at(step.from),
			...(line ? [{ kind: "ride" as const, line }] : []),
			...at(step.to),
		];
	});
	for (const id of elevatorIds)
		if (!placed.has(id)) items.push({ kind: "elevator", id });

	const lineCount = `${lines.length} line${lines.length === 1 ? "" : "s"}`;
	const ariaLabel = !dependencies.verified
		? `${lineCount}, elevator details not verified`
		: elevatorIds.length === 0
			? `${lineCount}, no elevator needed`
			: `${lineCount}, ${elevatorIds.length} elevator${elevatorIds.length === 1 ? "" : "s"}`;

	return (
		<div className="flex h-6 items-center" role="img" aria-label={ariaLabel}>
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

/**
 * What the route list knows: the latest status report of each elevator. It says "Reported working",
 * never "No issues detected", because it holds no forecast for the time you pass.
 */
export function WatchState({
	route,
	elevators,
	className,
}: {
	route: Route;
	elevators: Map<string, Elevator>;
	className?: string;
}) {
	const status = routeStatus(route, elevators);
	if (status.kind === "unverified")
		return (
			<p className={cn("text-caption text-muted-foreground", className)}>
				Elevator details not verified for this route
			</p>
		);
	if (status.kind === "elevator-free")
		return (
			<p className={cn("text-caption flex items-center gap-1.5", className)}>
				<StatusGlyph state="working" size={18} />
				<span className="text-success font-semibold">{NO_ELEVATOR_NEEDED}</span>
			</p>
		);
	return (
		<p className={cn("text-caption flex items-center gap-1.5", className)}>
			<StatusGlyph state={status.state} size={18} />
			<span className={cn("font-semibold", ELEVATOR_STATES[status.state].text)}>
				{status.label}
			</span>
			<span className="text-muted-foreground truncate">
				Current status · {status.count} elevator{status.count === 1 ? "" : "s"}
			</span>
		</p>
	);
}

export const elevatorMap = (list: Elevator[] | undefined) =>
	new Map((list ?? []).map((elevator) => [elevator.id, elevator]));
