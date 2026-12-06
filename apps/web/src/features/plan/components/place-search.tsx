import { Button } from "@mira/ui/components/button";
import { Skeleton } from "@mira/ui/components/skeleton";
import { cn } from "@mira/ui/lib/utils";
import {
	MagnifyingGlassIcon,
	MapPinIcon,
	NavigationArrowIcon,
	RecordIcon,
	WarningCircleIcon,
	XIcon,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";

import { placesQueryOptions } from "../api/search-places";
import { announcementOf, searchStateOf } from "./search-state";

export type PlaceChoice = { id: string; name: string };

export const CURRENT_LOCATION = "Current location";

/** Navitia takes "lon;lat" as a place id: 5 decimals is about a metre. */
export const currentLocation = ({
	longitude,
	latitude,
}: GeolocationCoordinates): PlaceChoice => ({
	id: `${longitude.toFixed(5)};${latitude.toFixed(5)}`,
	name: CURRENT_LOCATION,
});

export function PlaceSearch({
	field,
	onPick,
	onClose,
}: {
	field: "from" | "to";
	onPick: (place: PlaceChoice) => void;
	onClose: () => void;
}) {
	const listId = useId();
	const [query, setQuery] = useState("");
	const [q, setQ] = useState("");
	const [active, setActive] = useState(0);
	const [locating, setLocating] = useState(false);
	const [locationError, setLocationError] = useState("");
	const input = useRef<HTMLInputElement>(null);
	// A location answer can arrive after Cancel: ignore it then.
	const closed = useRef(false);
	useEffect(() => {
		closed.current = false;
		return () => {
			closed.current = true;
		};
	}, []);

	// Wait for a pause in typing before asking PRIM.
	useEffect(() => {
		const timeout = setTimeout(() => setQ(query.trim()), 250);
		return () => clearTimeout(timeout);
	}, [query]);

	const { data, isFetching, isError, refetch } = useQuery(
		placesQueryOptions(q),
	);
	const results = data ?? [];

	// A new list starts on its first option.
	const [listShown, setListShown] = useState(data);
	if (data !== listShown) {
		setListShown(data);
		setActive(0);
	}
	const state = searchStateOf({
		q,
		typed: query.trim(),
		isFetching,
		isError,
		count: results.length,
	});
	const searching = state !== "idle";
	const shown = searching ? results : [];
	// The list matches what is typed, so Enter picks what you see.
	const settled = q === query.trim() && !isFetching;

	const locate = () => {
		if (!navigator.geolocation) {
			setLocationError("This browser cannot share your location.");
			return;
		}
		setLocating(true);
		setLocationError("");
		navigator.geolocation.getCurrentPosition(
			({ coords }) => {
				if (!closed.current) onPick(currentLocation(coords));
			},
			(error) => {
				if (closed.current) return;
				setLocating(false);
				setLocationError(
					error.code === error.PERMISSION_DENIED
						? "Location access is off. Allow it in your browser settings, or search for a place."
						: "Your location is unavailable right now. Search for a place instead.",
				);
			},
			{ timeout: 10_000 },
		);
	};

	const retry = () => {
		void refetch();
		input.current?.focus();
	};

	const announcement = announcementOf(state, q, results.length);
	const visibleStatus =
		locationError || (state === "empty" ? announcement : "");

	return (
		<div className="pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-8">
			<div className="flex items-center gap-2 px-4 pb-2">
				<div className="ui-raised focus-within:border-foreground/30 flex h-14 flex-1 items-center gap-3 rounded-full px-4">
					<MagnifyingGlassIcon
						aria-hidden
						className="text-muted-foreground size-5"
					/>
					<input
						// biome-ignore lint/a11y/noAutofocus: the search view opens because the user asked to type a place.
						autoFocus
						ref={input}
						role="combobox"
						aria-expanded={shown.length > 0}
						aria-controls={listId}
						aria-activedescendant={
							shown.length ? `${listId}-${active}` : undefined
						}
						aria-autocomplete="list"
						enterKeyHint="search"
						aria-label={
							field === "from" ? "Search starting point" : "Search destination"
						}
						placeholder={field === "from" ? "Starting point" : "Where to?"}
						autoComplete="off"
						value={query}
						onChange={(event) => {
							setQuery(event.target.value);
							setLocationError("");
						}}
						onKeyDown={(event) => {
							if (event.nativeEvent.isComposing) return;
							if (event.key === "ArrowDown") {
								event.preventDefault();
								setActive((i) =>
									Math.max(0, Math.min(i + 1, shown.length - 1)),
								);
							} else if (event.key === "ArrowUp") {
								event.preventDefault();
								setActive((i) => Math.max(i - 1, 0));
							} else if (event.key === "Enter") {
								// The focus moves to the From/To button on pick: keep this
								// Enter from pressing it too.
								event.preventDefault();
								const place = shown[active];
								if (settled && place) onPick(place);
							} else if (event.key === "Escape") {
								onClose();
							}
						}}
						className="text-body placeholder:text-muted-foreground h-full min-w-0 flex-1 bg-transparent outline-none"
					/>
					{query && (
						<button
							type="button"
							aria-label="Clear search"
							onClick={() => {
								setQuery("");
								input.current?.focus();
							}}
							className="hover:bg-surface -mr-2 flex size-10 items-center justify-center rounded-full"
						>
							<XIcon aria-hidden className="size-4" />
						</button>
					)}
				</div>
				<Button variant="ghost" size="sm" onClick={onClose}>
					Cancel
				</Button>
			</div>

			{field === "from" && !searching && (
				<div className="px-4">
					<button
						type="button"
						disabled={locating}
						onClick={locate}
						className="pressable ui-card rounded-panel flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-white disabled:opacity-60"
					>
						<NavigationArrowIcon
							aria-hidden
							weight="fill"
							className="text-brand size-[18px] shrink-0"
						/>
						<span className="font-semibold">
							{locating ? "Finding your location…" : CURRENT_LOCATION}
						</span>
					</button>
				</div>
			)}

			<div
				id={listId}
				role="listbox"
				aria-label="Suggestions"
				aria-busy={state === "loading"}
				className="flex flex-col gap-2 px-4"
			>
				{shown.map((place, i) => {
					const Icon = place.type === "station" ? RecordIcon : MapPinIcon;
					// PRIM names read "Gare de Lyon (Paris)": the town goes on the second line.
					const [, name = place.name, town] =
						place.name.match(/^(.*) \((.*)\)$/) ?? [];
					return (
						// biome-ignore lint/a11y/useKeyWithClickEvents: the keyboard drives the list from the combobox input.
						<div
							key={place.id}
							id={`${listId}-${i}`}
							role="option"
							tabIndex={-1}
							aria-selected={i === active}
							// Keep the focus in the input when an option is clicked.
							onMouseDown={(event) => event.preventDefault()}
							onClick={() => onPick(place)}
							className={cn(
								"pressable ui-card rounded-panel flex min-h-14 w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left hover:bg-white",
								i === active && "border-foreground/30 bg-white",
							)}
						>
							<Icon
								aria-hidden
								className="text-muted-foreground size-[18px] shrink-0"
							/>
							<span className="min-w-0 flex-1">
								<span className="block truncate font-semibold">{name}</span>
								{town && (
									<span className="text-caption text-muted-foreground block truncate">
										{town}
									</span>
								)}
							</span>
						</div>
					);
				})}
			</div>

			{/* One live region, always mounted, so screen readers hear each change. */}
			<p
				aria-live="polite"
				className={cn(
					"text-caption text-muted-foreground px-6 text-center",
					visibleStatus ? "py-6" : "sr-only",
				)}
			>
				{locationError || announcement}
			</p>

			{state === "error" && (
				<div
					role="alert"
					className="bg-danger-surface rounded-panel mx-4 mt-2 grid justify-items-start gap-3 px-4 py-3"
				>
					<p className="text-caption text-danger flex gap-1.5 font-semibold">
						<WarningCircleIcon
							aria-hidden
							weight="bold"
							className="mt-px size-4 shrink-0"
						/>
						<span>We couldn't search for “{q}”. Try again in a moment.</span>
					</p>
					<Button variant="secondary" size="sm" onClick={retry}>
						Try again
					</Button>
				</div>
			)}

			{state === "loading" && results.length === 0 && (
				<div className="space-y-2 px-4 py-2">
					<Skeleton className="rounded-panel h-14" />
					<Skeleton className="rounded-panel h-14" />
				</div>
			)}
		</div>
	);
}
