import { Button } from "@mira/ui/components/button";
import { Skeleton } from "@mira/ui/components/skeleton";
import { cn } from "@mira/ui/lib/utils";
import {
	MagnifyingGlassIcon,
	MapPinIcon,
	RecordIcon,
	XIcon,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { type Place, placesQueryOptions } from "../api/search-places";

export function PlaceSearch({
	field,
	onPick,
	onClose,
}: {
	field: "from" | "to";
	onPick: (place: Place) => void;
	onClose: () => void;
}) {
	const [query, setQuery] = useState("");
	const [q, setQ] = useState("");

	// Wait for a pause in typing before asking PRIM.
	useEffect(() => {
		const timeout = setTimeout(() => setQ(query.trim()), 250);
		return () => clearTimeout(timeout);
	}, [query]);

	const {
		data: results = [],
		isFetching,
		isError,
	} = useQuery(placesQueryOptions(q));
	const searching = q.length >= 2;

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
						enterKeyHint="search"
						aria-label={
							field === "from" ? "Search starting point" : "Search destination"
						}
						placeholder={field === "from" ? "Starting point" : "Where to?"}
						autoComplete="off"
						value={query}
						onChange={(event) => setQuery(event.target.value)}
						onKeyDown={(event) => {
							if (event.key === "Enter" && results[0]) {
								onPick(results[0]);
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
							onClick={() => setQuery("")}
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

			{searching && (
				<ul aria-label="Suggestions" className="flex flex-col gap-2 px-4">
					{results.map((place, i) => {
						const Icon = place.type === "station" ? RecordIcon : MapPinIcon;
						// PRIM names read "Gare de Lyon (Paris)": the town goes on the second line.
						const [, name = place.name, town] =
							place.name.match(/^(.*) \((.*)\)$/) ?? [];
						return (
							<li key={place.id}>
								<button
									type="button"
									onClick={() => onPick(place)}
									className={cn(
										"pressable ui-card rounded-panel flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-white",
										// Enter picks the first result, so it looks selected.
										i === 0 && "border-foreground/30 bg-white",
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
								</button>
							</li>
						);
					})}
				</ul>
			)}
			{searching && !isFetching && (isError || results.length === 0) && (
				<p
					aria-live="polite"
					className="text-caption text-muted-foreground px-6 py-6 text-center"
				>
					{isError
						? "Search is unavailable right now. Try again in a moment."
						: `No places match “${q}”.`}
				</p>
			)}
			{searching && isFetching && results.length === 0 && (
				<div className="space-y-2 px-4 py-2">
					<span className="sr-only">Searching</span>
					<Skeleton className="rounded-panel h-14" />
					<Skeleton className="rounded-panel h-14" />
				</div>
			)}
		</div>
	);
}
