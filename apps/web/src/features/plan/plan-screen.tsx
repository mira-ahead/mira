import { Button } from "@mira/ui/components/button";
import { Switch } from "@mira/ui/components/switch";
import { ToggleGroup, ToggleGroupItem } from "@mira/ui/components/toggle-group";
import { cn } from "@mira/ui/lib/utils";
import { ArrowsDownUpIcon, MapPinIcon } from "@phosphor-icons/react";
import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useEffect, useState } from "react";

import { ScreenHeader } from "@/components/shell/screen-header";
import { PlaceSearch } from "./components/place-search";

type PlaceChoice = { id: string; name: string };

const nowTime = () => new Date().toTimeString().slice(0, 5);

function SectionTitle({ children }: { children: ReactNode }) {
	return (
		<h2 className="font-display px-5 pt-9 pb-3 text-[1.1875rem]">{children}</h2>
	);
}

export function PlanScreen() {
	const navigate = useNavigate();
	const [from, setFrom] = useState<PlaceChoice | null>(null);
	const [to, setTo] = useState<PlaceChoice | null>(null);
	const [editing, setEditing] = useState<"from" | "to" | null>("to");
	const [mode, setMode] = useState<"departAt" | "arriveBy">("departAt");
	const [day, setDay] = useState(0);
	const [time, setTime] = useState(nowTime);

	useEffect(() => {
		navigator.geolocation?.getCurrentPosition(({ coords }) =>
			setFrom(
				(current) =>
					current ?? {
						// Navitia takes "lon;lat" as a place id.
						id: `${coords.longitude};${coords.latitude}`,
						name: "Current location",
					},
			),
		);
	}, []);

	if (editing) {
		return (
			<div className="min-h-0 flex-1 overflow-y-auto">
				<PlaceSearch
					field={editing}
					onPick={(place) => {
						(editing === "from" ? setFrom : setTo)(place);
						setEditing(null);
					}}
					onClose={() => setEditing(null)}
				/>
			</div>
		);
	}

	const samePlace = from && to && from.id === to.id;
	const ready = from && to && !samePlace && time;

	const findRoutes = () => {
		if (!from || !to) return;
		const at = new Date();
		at.setDate(at.getDate() + day);
		at.setHours(Number(time.slice(0, 2)), Number(time.slice(3, 5)), 0, 0);
		void navigate({
			to: "/routes",
			search:
				mode === "departAt"
					? { from: from.id, to: to.id, departAt: at.toISOString() }
					: { from: from.id, to: to.id, arriveBy: at.toISOString() },
		});
	};

	return (
		<div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
			<ScreenHeader title="Plan a journey" backTo="/journeys" />

			<div className="ui-card rounded-panel mx-4 flex items-stretch gap-2 p-1.5">
				<div
					aria-hidden
					className="flex flex-col items-center justify-center gap-1 py-4 pl-2"
				>
					<span className="border-foreground size-3 rounded-full border-[3px]" />
					<span className="h-8 w-px border-l-2 border-dotted border-[#b3a89b]" />
					<MapPinIcon weight="fill" className="text-brand size-4" />
				</div>
				<div className="divide-border/70 min-w-0 flex-1 divide-y">
					{(
						[
							["from", "From", from, "Choose a starting point"],
							["to", "To", to, "Choose a destination"],
						] as const
					).map(([field, label, place, placeholder]) => (
						<button
							key={field}
							type="button"
							onClick={() => setEditing(field)}
							className="flex h-14 w-full flex-col justify-center px-2 text-left"
						>
							<span className="text-caption text-muted-foreground">
								{label}
							</span>
							<span
								className={cn(
									"truncate text-[0.9375rem] font-semibold",
									!place && "text-muted-foreground",
								)}
							>
								{place?.name ?? placeholder}
							</span>
						</button>
					))}
				</div>
				<button
					type="button"
					aria-label="Swap start and destination"
					onClick={() => {
						setFrom(to);
						setTo(from);
					}}
					className="pressable hover:bg-surface flex size-12 items-center justify-center self-center rounded-full"
				>
					<ArrowsDownUpIcon aria-hidden className="size-5" />
				</button>
			</div>

			<SectionTitle>When</SectionTitle>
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
				<div className="flex gap-2">
					{["Today", "Tomorrow"].map((label, offset) => (
						<button
							key={label}
							type="button"
							aria-pressed={day === offset}
							onClick={() => setDay(offset)}
							className={cn(
								"text-caption h-12 flex-1 rounded-full border font-semibold",
								day === offset ? "ui-dark" : "btn-outline",
							)}
						>
							{label}
						</button>
					))}
					<label className="ui-card focus-within:border-foreground/30 flex h-12 flex-1 items-center gap-2 rounded-full px-4">
						<span className="sr-only">Time</span>
						<input
							type="time"
							required
							value={time}
							onChange={(event) => setTime(event.target.value)}
							className="text-body tabular min-w-0 flex-1 bg-transparent font-semibold outline-none"
						/>
					</label>
				</div>
			</div>

			<SectionTitle>Your needs</SectionTitle>
			<div className="px-4">
				<div className="ui-card rounded-panel flex min-h-[68px] items-center gap-4 px-4 py-3">
					<div id="step-free-label" className="min-w-0 flex-1">
						<span className="block font-semibold">Step-free access</span>
						<span className="text-caption text-muted-foreground block">
							Always on: routes with stairs are never offered
						</span>
					</div>
					{/* Locked on: step-free access is the reason Mira exists. */}
					<Switch checked readOnly aria-labelledby="step-free-label" />
				</div>
			</div>

			<div className="from-background via-background to-background/0 sticky bottom-0 mt-auto bg-gradient-to-t px-4 pt-6 pb-4">
				<Button
					size="lg"
					className="w-full"
					disabled={!ready}
					onClick={findRoutes}
				>
					Find routes
				</Button>
				{samePlace && (
					<p className="text-caption text-danger mt-2 text-center">
						Start and destination are the same.
					</p>
				)}
			</div>
		</div>
	);
}
