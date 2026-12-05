import { Button } from "@mira/ui/components/button";
import { Switch } from "@mira/ui/components/switch";
import { ToggleGroup, ToggleGroupItem } from "@mira/ui/components/toggle-group";
import { cn } from "@mira/ui/lib/utils";
import { ArrowsDownUpIcon, MapPinIcon } from "@phosphor-icons/react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { type ReactNode, useEffect, useReducer, useRef, useState } from "react";

import { ScreenHeader } from "@/components/shell/screen-header";
import {
	currentLocation,
	type PlaceChoice,
	PlaceSearch,
} from "./components/place-search";
import { nextDay, parisInstant, parisNow, planDate } from "./paris-time";

type Field = "from" | "to";

const place = (id?: string, name?: string): PlaceChoice | null =>
	id && name ? { id, name } : null;

function SectionTitle({ children }: { children: ReactNode }) {
	return (
		<h2 className="font-display px-5 pt-9 pb-3 text-[1.1875rem]">{children}</h2>
	);
}

export function PlanScreen() {
	const navigate = useNavigate();
	const search = useSearch({ from: "/_app/plan" });
	const now = parisNow();
	const today = now.date;
	const tomorrow = nextDay(today);

	// Seeded from the URL, so Back from /routes brings the plan back.
	const [from, setFrom] = useState(() => place(search.from, search.fromName));
	const [to, setTo] = useState(() => place(search.to, search.toName));
	const [editing, setEditing] = useState<Field | null>(() =>
		search.to ? null : "to",
	);
	const [mode, setMode] = useState(search.mode ?? "departAt");
	// A Paris date, so "Tomorrow" stays the same day across midnight. Any
	// other date (an old or hand-made URL) falls back to today.
	const [chosenDate, setDate] = useState(search.date);
	const date = planDate(chosenDate, today);
	// null until the user picks a time: it then means "now", read when "Find
	// routes" is pressed, so a long search never leaves it in the past.
	const [time, setTime] = useState<string | null>(search.time ?? null);
	const [, rerender] = useReducer((n: number) => n + 1, 0);
	// Keep the "now" shown in the time input current.
	useEffect(() => {
		if (time !== null) return;
		const id = setInterval(rerender, 30_000);
		return () => clearInterval(id);
	}, [time]);

	useEffect(() => {
		void navigate({
			to: "/plan",
			replace: true,
			search: {
				from: from?.id,
				fromName: from?.name,
				to: to?.id,
				toName: to?.name,
				mode,
				date,
				time: time || undefined,
			},
		});
	}, [navigate, from, to, mode, date, time]);

	// Fill "Current location" only when the browser already allows it: the
	// permission prompt waits until the user picks it in the From search.
	const prefilled = useRef(false);
	useEffect(() => {
		if (prefilled.current || search.from) return;
		prefilled.current = true;
		void navigator.permissions
			?.query({ name: "geolocation" })
			.then(({ state }) => {
				if (state !== "granted") return;
				navigator.geolocation.getCurrentPosition(({ coords }) =>
					setFrom((current) => current ?? currentLocation(coords)),
				);
			})
			.catch(() => {});
	}, [search.from]);

	// Give the focus back to the field the search was opened from.
	const fieldButtons = useRef<Partial<Record<Field, HTMLButtonElement | null>>>(
		{},
	);
	const lastEdited = useRef<Field | null>(editing);
	useEffect(() => {
		if (editing) lastEdited.current = editing;
		else if (lastEdited.current)
			fieldButtons.current[lastEdited.current]?.focus();
	}, [editing]);

	if (editing) {
		return (
			<div className="min-h-0 flex-1 overflow-y-auto">
				<PlaceSearch
					field={editing}
					onPick={(picked) => {
						(editing === "from" ? setFrom : setTo)({
							id: picked.id,
							name: picked.name,
						});
						setEditing(null);
					}}
					onClose={() => setEditing(null)}
				/>
			</div>
		);
	}

	// The time input works to the minute, so the current minute is still bookable.
	const isPast = (instant: Date) => instant.getTime() < Date.now() - 60_000;
	const instant = () => parisInstant(date, time ?? parisNow().time);
	const at = instant();
	const samePlace = from && to && from.id === to.id;
	const past = at && isPast(at);
	const ready = from && to && !samePlace && at && !past;
	let reason = "";
	if (samePlace) reason = "Start and destination are the same.";
	else if (!at) reason = "Pick a time.";
	else if (past)
		reason = "This time has passed. Pick a later time or Tomorrow.";

	const findRoutes = () => {
		const at = instant();
		// The screen may have sat open since its last render: check again.
		if (!from || !to || !at || isPast(at)) return rerender();
		void navigate({
			to: "/routes",
			search: {
				from: from.id,
				fromName: from.name,
				to: to.id,
				toName: to.name,
				...(mode === "departAt"
					? { departAt: at.toISOString() }
					: { arriveBy: at.toISOString() }),
			},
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
							ref={(button) => {
								fieldButtons.current[field] = button;
							}}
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
								"text-caption h-12 flex-1 rounded-full border font-semibold",
								date === day ? "ui-dark" : "btn-outline",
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
							value={time ?? now.time}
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
				{reason && (
					<p className="text-caption text-danger mt-2 text-center">{reason}</p>
				)}
			</div>
		</div>
	);
}
