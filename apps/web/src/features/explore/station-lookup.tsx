import { Button } from "@mira/ui/components/button";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { elevatorsQueryOptions } from "@/features/elevators/api/get-elevators";
import { ElevatorConditions } from "./elevator-conditions";
import { matchingElevators, stationText } from "./station-search";

export function StationLookup({ onClose }: { onClose: () => void }) {
	const [search, setSearch] = useState("");
	const term = stationText(search);
	const { data, isPending, isError, refetch } = useQuery(elevatorsQueryOptions);
	return (
		<div className="h-[65dvh] py-5">
			<h2 className="font-display mb-4 px-4 text-xl">
				Check station elevators
			</h2>
			<div className="flex items-center gap-2 px-4">
				<label className="ui-field flex h-12 min-w-0 flex-1 items-center gap-2 rounded-full px-4 focus-within:ring-2">
					<MagnifyingGlassIcon aria-hidden className="size-5" />
					<input
						type="search"
						onKeyDown={(event) => {
							if (event.key === "Escape" && !event.nativeEvent.isComposing) {
								event.preventDefault();
								onClose();
							}
						}}
						aria-label="Find a station"
						placeholder="Find a station"
						className="min-w-0 flex-1 outline-none"
						value={search}
						onChange={(event) => setSearch(event.target.value)}
					/>
				</label>
				<Button variant="ghost" size="sm" onClick={onClose}>
					Cancel
				</Button>
			</div>
			{isError ? (
				<div role="alert" className="space-y-2 p-4">
					<p>Elevator states are unavailable right now.</p>
					<Button variant="secondary" onClick={() => void refetch()}>
						Try again
					</Button>
				</div>
			) : (
				term && (
					<ElevatorConditions
						key={term}
						searching
						elevators={matchingElevators(data?.elevators ?? [], term)}
						isPending={isPending}
						isError={isError}
					/>
				)
			)}
		</div>
	);
}
