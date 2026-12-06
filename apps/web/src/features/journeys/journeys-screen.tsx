import { buttonVariants } from "@mira/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@mira/ui/components/dropdown-menu";
import {
	CalendarBlankIcon,
	DotsThreeIcon,
	PlusIcon,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { ProfileButton } from "@/components/shell/profile-button";
import { SkyHero } from "@/components/shell/sky-hero";
import { LineBadge } from "@/components/transit/line-badge";
import {
	type Elevator,
	elevatorsQueryOptions,
} from "@/features/elevators/api/get-elevators";
import {
	daysFromToday,
	formatDay,
	formatTime,
} from "@/features/forecast/format";
import type { Route } from "@/features/routes/api/get-routes";
import {
	elevatorMap,
	RouteStrip,
	routeLines,
	WatchState,
} from "@/features/routes/route-strip";
import { greeting } from "./greeting";
import { JourneyAlert } from "./journey-alert";
import { deleteJourney, type SavedJourney, useJourneys } from "./store";

// ponytail: the journey details route lands in its own PR, so this path is not typed yet.
const detailsPath = (journey: SavedJourney) =>
	`/journeys/${journey.id}` as "/journeys";

const day = (iso: string) => {
	const days = daysFromToday(iso);
	return days === 0 ? "Today" : days === 1 ? "Tomorrow" : formatDay(iso);
};

function countdown(iso: string) {
	const min = Math.round((new Date(iso).getTime() - Date.now()) / 60_000);
	if (min <= 0) return "now";
	if (min < 60) return `in ${min} min`;
	const h = Math.round(min / 60);
	return h < 48 ? `in ${h} h` : `in ${Math.round(h / 24)} days`;
}

function NextJourney({
	journey,
	elevators,
}: {
	journey: SavedJourney;
	elevators: Map<string, Elevator>;
}) {
	const route = journey.route as Route;
	return (
		<Link
			to={detailsPath(journey)}
			className="ui-raised rounded-panel pressable block px-5 pt-4 pb-4"
		>
			<p className="text-caption flex items-baseline justify-between gap-3">
				<span className="text-brand font-semibold">Next journey</span>
				<span className="text-muted-foreground tabular">
					{day(journey.departAt)} · {countdown(journey.departAt)}
				</span>
			</p>
			<div className="mt-3 flex items-end justify-between gap-3">
				<div className="min-w-0">
					<p className="text-caption text-muted-foreground">Leave</p>
					<p className="tabular text-[2rem] leading-9 font-semibold">
						{formatTime(journey.departAt)}
					</p>
					<p className="text-caption truncate">{journey.from.name}</p>
				</div>
				<div className="min-w-0 text-right">
					<p className="text-caption text-muted-foreground">Arrive</p>
					<p className="tabular text-[2rem] leading-9 font-semibold">
						{formatTime(journey.arriveAt)}
					</p>
					<p className="text-caption truncate">{journey.to.name}</p>
				</div>
			</div>
			<div className="mt-4">
				<RouteStrip route={route} elevators={elevators} />
			</div>
			<div className="border-border/70 mt-3 flex items-center justify-between gap-3 border-t pt-3">
				<WatchState route={route} elevators={elevators} className="min-w-0" />
				<span className="flex shrink-0 gap-1">
					{routeLines(route, elevators).map((line) => (
						<LineBadge key={line.id} line={line} />
					))}
				</span>
			</div>
		</Link>
	);
}

function UpcomingRow({
	journey,
	elevators,
}: {
	journey: SavedJourney;
	elevators: Map<string, Elevator>;
}) {
	return (
		<li className="ui-card rounded-panel relative">
			<Link
				to={detailsPath(journey)}
				className="pressable block rounded-[inherit] px-4 py-3 pr-14"
			>
				<span className="text-caption text-muted-foreground tabular block">
					{day(journey.departAt)} · Leave {formatTime(journey.departAt)}
				</span>
				<span className="block truncate text-[1.0625rem] font-semibold">
					{journey.to.name}
				</span>
				<WatchState route={journey.route as Route} elevators={elevators} />
			</Link>
			<DropdownMenu>
				<DropdownMenuTrigger
					aria-label={`Actions for ${journey.to.name}`}
					className="pressable hover:bg-secondary text-muted-foreground absolute top-1/2 right-2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full"
				>
					<DotsThreeIcon weight="bold" className="size-5" />
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end" className="w-44">
					<DropdownMenuItem
						variant="destructive"
						onClick={() => deleteJourney(journey.id)}
					>
						Delete
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
		</li>
	);
}

export function JourneysScreen() {
	const journeys = useJourneys();
	const elevators = elevatorMap(
		useQuery(elevatorsQueryOptions).data?.elevators,
	);
	// ponytail: a journey leaves home once it has arrived; it stays on the device.
	const now = new Date().toISOString();
	const [next, ...upcoming] = journeys
		.filter((journey) => journey.arriveAt > now)
		.sort((a, b) => a.departAt.localeCompare(b.departAt));

	return (
		<div className="min-h-0 flex-1 overflow-y-auto">
			<SkyHero
				title={greeting(new Date())}
				trailing={<ProfileButton />}
				className="min-h-[248px]"
			/>
			<div className="relative -mt-6 space-y-3 px-4 pb-6">
				{journeys.map((journey) => (
					<JourneyAlert key={journey.id} journey={journey} />
				))}
				{next ? (
					<NextJourney journey={next} elevators={elevators} />
				) : (
					<section className="ui-raised rounded-panel px-5 py-5 text-center">
						<h2 className="text-[1.1875rem] font-semibold">No journeys yet</h2>
						<p className="text-caption text-muted-foreground mt-1">
							Mira watches the elevators on your saved journeys.
						</p>
					</section>
				)}
				<div className="space-y-2">
					<Link
						to="/plan"
						className={buttonVariants({
							variant: "default",
							className: "w-full",
						})}
					>
						<PlusIcon aria-hidden className="mr-1.5 size-5" />
						Plan a journey
					</Link>
					<p className="text-caption text-muted-foreground text-center">
						Questions about an elevator or a route?{" "}
						<Link to="/ask" className="text-brand font-semibold underline">
							Ask Mira
						</Link>
					</p>
				</div>
				{upcoming.length > 0 && (
					<section className="mt-8">
						<h2 className="font-display mb-3 flex items-center gap-2 px-1 text-[1.1875rem]">
							<CalendarBlankIcon aria-hidden className="size-[18px]" />
							Upcoming
						</h2>
						<ul className="grid gap-2">
							{upcoming.map((journey) => (
								<UpcomingRow
									key={journey.id}
									journey={journey}
									elevators={elevators}
								/>
							))}
						</ul>
					</section>
				)}
			</div>
		</div>
	);
}
