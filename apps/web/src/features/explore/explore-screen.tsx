import { Badge } from "@mira/ui/components/badge";
import { Button } from "@mira/ui/components/button";
import { cn } from "@mira/ui/lib/utils";
import {
	CheckCircleIcon,
	CrosshairSimpleIcon,
	QuestionIcon,
	XCircleIcon,
	XIcon,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import * as maplibregl from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { ScreenHeader } from "@/components/shell/screen-header";
import {
	type Elevator,
	elevatorsQueryOptions,
} from "@/features/elevators/api/get-elevators";

// maplibre finds its worker next to its own file, which bundlers move.
maplibregl.setWorkerUrl(workerUrl);

type State = Elevator["state"];

// Ordered from worst to best: a station takes the worst state of its elevators.
const STATES = {
	out_of_service: {
		label: "Out of service",
		pin: "bg-danger",
		badge: "danger",
		icon: <XCircleIcon />,
	},
	no_recent_data: {
		label: "No recent data",
		pin: "bg-unknown",
		badge: "unknown",
		icon: <QuestionIcon />,
	},
	working: {
		label: "Working",
		pin: "bg-success",
		badge: "success",
		icon: <CheckCircleIcon />,
	},
} as const satisfies Record<State, unknown>;

const WORST_FIRST = Object.keys(STATES) as State[];

const CHATELET: [number, number] = [2.347, 48.8589];
const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";

type Station = {
	id: string;
	name: string;
	position: [number, number];
	state: State;
	elevators: Elevator[];
};

// IDFM only gives the station position, so all its elevators share one pin.
function toStations(elevators: Elevator[]): Station[] {
	const stations = new Map<string, Station>();
	for (const elevator of elevators) {
		const station = stations.get(elevator.stationId) ?? {
			id: elevator.stationId,
			name: elevator.stationName,
			position: [elevator.location.lon, elevator.location.lat],
			state: "working",
			elevators: [],
		};
		station.elevators.push(elevator);
		if (
			WORST_FIRST.indexOf(elevator.state) < WORST_FIRST.indexOf(station.state)
		) {
			station.state = elevator.state;
		}
		stations.set(station.id, station);
	}
	return [...stations.values()];
}

function centerOnUser(map: maplibregl.Map, onError?: () => void) {
	if (!navigator.geolocation) return onError?.();
	navigator.geolocation.getCurrentPosition(
		({ coords }) =>
			map.flyTo({ center: [coords.longitude, coords.latitude], zoom: 15 }),
		() => onError?.(),
		// Some browsers never answer when no location provider exists.
		{ timeout: 10_000 },
	);
}

export function ExploreScreen() {
	const container = useRef<HTMLDivElement>(null);
	const [map, setMap] = useState<maplibregl.Map>();
	const [selectedId, setSelectedId] = useState<string>();
	const { data, isError } = useQuery(elevatorsQueryOptions);
	const stations = useMemo(
		() => toStations(data?.elevators ?? []),
		[data?.elevators],
	);
	const selected = stations.find((station) => station.id === selectedId);

	useEffect(() => {
		if (!container.current) return;
		const instance = new maplibregl.Map({
			container: container.current,
			style: STYLE_URL,
			center: CHATELET,
			zoom: 14,
			attributionControl: { compact: true },
		});
		// Stays on Châtelet when location is refused or unavailable.
		centerOnUser(instance);
		setMap(instance);
		return () => instance.remove();
	}, []);

	useEffect(() => {
		if (!map) return;
		const markers = stations.map((station) => {
			const pin = document.createElement("button");
			pin.type = "button";
			pin.className = cn(
				"size-5 cursor-pointer rounded-full border-2 border-white shadow-md",
				STATES[station.state].pin,
			);
			pin.setAttribute(
				"aria-label",
				`${station.name}: ${STATES[station.state].label}`,
			);
			pin.addEventListener("click", () => setSelectedId(station.id));
			return new maplibregl.Marker({ element: pin })
				.setLngLat(station.position)
				.addTo(map);
		});
		return () => {
			for (const marker of markers) marker.remove();
		};
	}, [map, stations]);

	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<ScreenHeader title="Explore" />
			<div className="relative grid min-h-0 flex-1">
				{/* maplibre makes its container position: relative, the grid cell gives it its size. */}
				<div ref={container} />

				<ul
					aria-label="Legend"
					className="ui-raised text-caption absolute top-3 left-3 grid gap-1 rounded-2xl px-3 py-2"
				>
					{WORST_FIRST.map((state) => (
						<li key={state} className="flex items-center gap-2">
							<span
								aria-hidden
								className={cn(
									"size-3 rounded-full border-2 border-white shadow",
									STATES[state].pin,
								)}
							/>
							{STATES[state].label}
						</li>
					))}
				</ul>

				{isError && (
					<p
						role="alert"
						className="ui-raised text-caption absolute top-3 right-3 left-3 mt-24 rounded-2xl px-3 py-2"
					>
						Elevator states are unavailable right now.
					</p>
				)}

				{map && (
					<Button
						variant="outline"
						size="icon"
						aria-label="Center on my location"
						className="absolute right-3 bottom-11"
						onClick={() =>
							centerOnUser(map, () =>
								toast.error("Your location is unavailable."),
							)
						}
					>
						<CrosshairSimpleIcon />
					</Button>
				)}

				{selected && (
					<section
						aria-labelledby="station-name"
						className="ui-raised absolute right-3 bottom-3 left-3 z-10 flex max-h-[60%] flex-col rounded-2xl"
					>
						<header className="flex items-center gap-2 py-2 pr-2 pl-4">
							<h2
								id="station-name"
								className="min-w-0 flex-1 truncate text-base font-semibold"
							>
								{selected.name}
							</h2>
							<Button
								variant="ghost"
								size="icon-sm"
								aria-label="Close"
								onClick={() => setSelectedId(undefined)}
							>
								<XIcon />
							</Button>
						</header>
						<ul className="divide-border divide-y overflow-y-auto px-4 pb-2">
							{selected.elevators.map((elevator) => (
								<li
									key={elevator.id}
									className="flex items-start justify-between gap-3 py-2"
								>
									<span className="text-caption min-w-0">
										{elevator.direction || elevator.situation}
									</span>
									<Badge
										variant={STATES[elevator.state].badge}
										icon={STATES[elevator.state].icon}
									>
										{STATES[elevator.state].label}
									</Badge>
								</li>
							))}
						</ul>
					</section>
				)}
			</div>
		</div>
	);
}
