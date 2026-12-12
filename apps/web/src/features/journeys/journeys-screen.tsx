import { buttonVariants } from "@mira/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@mira/ui/components/dropdown-menu";
import {
	CalendarBlankIcon,
	CaretRightIcon,
	DotsThreeIcon,
	PlusIcon,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ProfileButton } from "@/components/shell/profile-button";
import { SkyHero } from "@/components/shell/sky-hero";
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
import { elevatorMap, RouteStrip } from "@/features/routes/route-strip";
import { greeting } from "./greeting";
import { JourneyStatus } from "./journey-status";
import { deleteJourney, type SavedJourney, useJourneys } from "./store";
import { useJourneyWatch } from "./watch";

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
	const query = useJourneyWatch(journey);
	const reports = new Map(elevators);
	for (const check of query.data?.checks ?? []) {
		if (check.elevator) reports.set(check.elevatorId, check.elevator);
		else reports.delete(check.elevatorId);
	}
	return (
		<article className="ui-raised rounded-panel px-5 py-4">
			<Link
				to="/journeys/$journeyId"
				params={{ journeyId: journey.id }}
				className="pressable block"
			>
				<p className="text-caption text-brand font-semibold">
					Next journey · {day(journey.departAt)} · {countdown(journey.departAt)}
				</p>
				<h2 className="font-display mt-1 flex items-center justify-between gap-2 text-[1.65rem] leading-8">
					{journey.to.name}
					<CaretRightIcon aria-hidden className="size-5 shrink-0" />
				</h2>
				<p className="text-muted-foreground mt-1 text-[15px]">
					From {journey.from.name}
				</p>
				<p className="tabular my-3 flex flex-wrap items-baseline gap-x-2 font-semibold">
					<span className="text-[1.375rem]">
						{formatTime(journey.departAt)}
					</span>{" "}
					→ {formatTime(journey.arriveAt)}
				</p>
				<RouteStrip route={route} elevators={reports} />
			</Link>
			<div className="border-border/70 mt-4 border-t pt-3">
				<JourneyStatus journey={journey} query={query} compact />
			</div>
		</article>
	);
}

function UpcomingRow({ journey }: { journey: SavedJourney }) {
	const query = useJourneyWatch(journey);
	return (
		<li className="ui-card rounded-panel relative">
			<Link
				to="/journeys/$journeyId"
				params={{ journeyId: journey.id }}
				className="pressable block rounded-[inherit] px-4 py-3 pr-14"
			>
				<span className="text-caption text-muted-foreground tabular block">
					{day(journey.departAt)} · Leave {formatTime(journey.departAt)}
				</span>
				<span className="block truncate text-[1.0625rem] font-semibold">
					{journey.to.name}
				</span>
			</Link>
			<div className="px-4 pb-3">
				<JourneyStatus journey={journey} query={query} compact />
			</div>
			<DropdownMenu>
				<DropdownMenuTrigger
					aria-label={`Actions for ${journey.to.name}`}
					className="pressable hover:bg-secondary text-muted-foreground absolute top-3 right-2 flex size-11 items-center justify-center rounded-full"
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
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), 30000);
		return () => clearInterval(timer);
	}, []);
	const [next, ...upcoming] = journeys
		.filter((journey) => Date.parse(journey.arriveAt) > now)
		.sort((a, b) => Date.parse(a.departAt) - Date.parse(b.departAt));

	return (
		<div className="min-h-0 flex-1 overflow-y-auto">
			<SkyHero
				title={greeting(new Date())}
				trailing={<ProfileButton />}
				className="min-h-[216px]"
			/>
			<div className="relative -mt-6 space-y-3 px-4 pb-6">
				{next ? (
					<NextJourney journey={next} elevators={elevators} />
				) : (
					<section className="ui-raised rounded-panel px-5 py-5 text-center">
						<h2 className="text-[1.1875rem] font-semibold">
							Check before you leave
						</h2>
						<p className="text-caption text-muted-foreground mt-1">
							Find a step-free route and check the elevators you’ll need.
						</p>
					</section>
				)}
				<div className="space-y-2">
					<Link
						to="/plan"
						className={buttonVariants({
							variant: next ? "outline" : "default",
							className: "w-full",
						})}
					>
						<PlusIcon aria-hidden className="mr-1.5 size-5" />
						Plan a journey
					</Link>
					{next && (
						<p className="text-caption text-muted-foreground text-center">
							Checks refresh only while this screen is open.
						</p>
					)}
				</div>
				{upcoming.length > 0 && (
					<section className="mt-8">
						<h2 className="font-display mb-3 flex items-center gap-2 px-1 text-[1.1875rem]">
							<CalendarBlankIcon aria-hidden className="size-[18px]" />
							Upcoming
						</h2>
						<ul className="grid gap-2">
							{upcoming.map((journey) => (
								<UpcomingRow key={journey.id} journey={journey} />
							))}
						</ul>
					</section>
				)}
			</div>
		</div>
	);
}
