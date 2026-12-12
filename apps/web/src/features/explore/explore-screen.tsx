import { cn } from "@mira/ui/lib/utils";
import {
	ArrowsVerticalIcon,
	CrosshairIcon,
	MagnifyingGlassIcon,
	SpinnerGapIcon,
	XIcon,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import * as maplibregl from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";

import { ProfileButton } from "@/components/shell/profile-button";
import { LineBadge } from "@/components/transit/line-badge";
import { StatusGlyph } from "@/components/transit/status-glyph";
import {
	type Elevator,
	elevatorsQueryOptions,
} from "@/features/elevators/api/get-elevators";
import {
	byUrgency,
	ELEVATOR_STATES,
	type ElevatorState,
} from "@/features/elevators/constants";

import { ElevatorConditions } from "./elevator-conditions";
import { MapLegend } from "./map-legend";
import { UserLocationDot } from "./user-location-dot";

// maplibre finds its worker next to its own file, which bundlers move.
maplibregl.setWorkerUrl(workerUrl);

// Where the map opens when the user's location is refused or unavailable.
const CHATELET: [number, number] = [2.347, 48.8589];
const MAP_STYLE_URL = "https://tiles.openfreemap.org/styles/positron";
// Below this zoom, 300 station labels would cover each other.
const LABELS_MIN_ZOOM = 15;

type Station = {
	id: string;
	name: string;
	position: [number, number];
	lines: Elevator["lines"];
	state: ElevatorState;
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
			lines: elevator.lines,
			state: "working",
			elevators: [],
		};
		station.elevators.push(elevator);
		if (byUrgency(elevator, station) < 0) station.state = elevator.state;
		stations.set(station.id, station);
	}
	// Worst first, so the panel opens on what needs attention.
	for (const station of stations.values()) station.elevators.sort(byUrgency);
	return [...stations.values()];
}

// "Auber: 2 of 19 elevators out of service", so the color is not the only signal.
function describeStation({ name, elevators }: Station) {
	const total = elevators.length;
	const noun = total === 1 ? "elevator" : "elevators";
	const count = (state: ElevatorState) =>
		elevators.filter((elevator) => elevator.state === state).length;
	const out = count("out_of_service");
	const unknown = count("no_recent_data");
	const parts = [
		out && `${out} of ${total} ${noun} out of service`,
		unknown && `${unknown} of ${total} ${noun} with no recent data`,
	].filter(Boolean);
	if (parts.length === 0) {
		parts.push(
			total === 1 ? "elevator working" : `all ${total} ${noun} working`,
		);
	}
	return `${name}: ${parts.join(", ")}`;
}

/** Warm, low-density palette applied on top of the Positron base style. */
function warmUpStyle(map: maplibregl.Map) {
	const set = (id: string, property: string, value: string | number) => {
		try {
			map.setPaintProperty(
				id,
				property as Parameters<maplibregl.Map["setPaintProperty"]>[1],
				value,
			);
		} catch {
			// Layer or property absent from this style version.
		}
	};
	for (const { id, type } of map.getStyle().layers) {
		if (type === "background") set(id, "background-color", "#F1E9DD");
		if (type === "fill") {
			if (/water/.test(id)) set(id, "fill-color", "#D3E2E4");
			else if (/park|grass|wood|forest|landcover|landuse_park/.test(id))
				set(id, "fill-color", "#E2E8D1");
			else if (/building/.test(id)) set(id, "fill-color", "#E8DDCF");
			else if (/landuse|residential/.test(id)) set(id, "fill-color", "#EEE5D9");
		}
		if (type === "line") {
			if (/water|river|waterway/.test(id)) set(id, "line-color", "#C7D9DC");
			else if (/rail|transit/.test(id)) set(id, "line-opacity", 0.35);
			else if (/casing/.test(id)) set(id, "line-color", "#E6DACB");
			else if (/highway|road|street|bridge|tunnel/.test(id))
				set(id, "line-color", "#FBF6EF");
			else if (/boundary|admin/.test(id)) set(id, "line-opacity", 0.2);
		}
		if (type === "symbol") {
			set(id, "text-color", "#7A7067");
			set(id, "text-halo-color", "#F7F2EA");
		}
	}
}

// getMap answers undefined when the map is gone or the user moved on.
function centerOnUser(
	getMap: () => maplibregl.Map | undefined,
	onPosition: (position: [number, number] | undefined) => void,
	onError?: () => void,
) {
	const fail = () => {
		onPosition(undefined);
		onError?.();
	};
	if (!navigator.geolocation) return fail();
	navigator.geolocation.getCurrentPosition(
		({ coords }) => {
			const position: [number, number] = [coords.longitude, coords.latitude];
			onPosition(position);
			getMap()?.flyTo({ center: position, zoom: LABELS_MIN_ZOOM });
		},
		fail,
		{ timeout: 10_000 },
	);
}

function MapMarker({
	map,
	position,
	zIndex,
	children,
}: {
	map: maplibregl.Map;
	position: [number, number];
	zIndex: number;
	children: ReactNode;
}) {
	// One marker for the component's life: a refetch moves it, never rebuilds it.
	const [marker] = useState(() => {
		const element = document.createElement("div");
		// A double click or double tap on a pin opens it, it must not zoom the
		// map too. ponytail: a pan can no longer start on a pin.
		for (const type of ["dblclick", "touchstart", "touchend"]) {
			element.addEventListener(type, (event) => event.stopPropagation());
		}
		return new maplibregl.Marker({ element });
	});
	const [lng, lat] = position;
	// Declared first: the marker needs a position before addTo.
	useEffect(() => {
		marker.setLngLat([lng, lat]);
	}, [marker, lng, lat]);
	useEffect(() => {
		marker.addTo(map);
		return () => {
			marker.remove();
		};
	}, [marker, map]);
	marker.getElement().style.zIndex = String(zIndex);
	return createPortal(children, marker.getElement());
}

function StationPin({
	station,
	selected,
	onOpen,
}: {
	station: Station;
	selected: boolean;
	onOpen: (pin: HTMLButtonElement) => void;
}) {
	return (
		<div className="relative">
			<div
				aria-hidden
				className="ui-raised pointer-events-none absolute bottom-full left-1/2 hidden -translate-x-1/2 items-center gap-1 rounded-full py-1 pr-2 pl-1.5 whitespace-nowrap group-data-[labels=true]/map:flex"
			>
				{station.lines.length > 0 && (
					<span className="flex gap-0.5">
						{station.lines.map((line) => (
							<LineBadge key={line.id} line={line} />
						))}
					</span>
				)}
				<span className="text-foreground text-[11px] font-semibold">
					{station.name}
				</span>
			</div>
			<button
				type="button"
				aria-label={describeStation(station)}
				aria-expanded={selected}
				aria-controls={selected ? "station-panel" : undefined}
				onClick={(event) => onOpen(event.currentTarget)}
				className="relative flex size-12 cursor-pointer items-center justify-center rounded-full"
			>
				<span
					className={cn(
						"border-surface text-surface shadow-float flex size-7 items-center justify-center rounded-full border-2 bg-gradient-to-b from-[#3d3530] to-[#1f1a17] transition-transform",
						selected && "ring-brand/30 scale-125 ring-4",
					)}
				>
					<ArrowsVerticalIcon aria-hidden weight="bold" className="size-3.5" />
				</span>
				<span
					aria-hidden
					className="ring-surface absolute top-0.5 right-0.5 rounded-full ring-2"
				>
					<StatusGlyph state={station.state} size={15} />
				</span>
			</button>
		</div>
	);
}

function StationPanel({
	station,
	onClose,
}: {
	station: Station;
	onClose: () => void;
}) {
	const panel = useRef<HTMLElement>(null);
	useEffect(() => {
		panel.current?.focus({ preventScroll: true });
	}, []);

	return (
		<section
			ref={panel}
			id="station-panel"
			tabIndex={-1}
			aria-labelledby="station-name"
			onKeyDown={(event) => event.key === "Escape" && onClose()}
			className="px-4 pb-2 outline-none"
		>
			<div className="flex items-start gap-3">
				<div className="min-w-0 flex-1">
					<h2
						id="station-name"
						className="text-[1.1875rem] leading-6 font-semibold"
					>
						{station.name}
					</h2>
					{station.lines.length > 0 && (
						<div className="mt-1 flex flex-wrap gap-0.5">
							{station.lines.map((line) => (
								<LineBadge key={line.id} line={line} />
							))}
						</div>
					)}
				</div>
				<button
					type="button"
					aria-label="Close station"
					onClick={onClose}
					className="pressable hover:bg-secondary -mr-1 flex size-11 items-center justify-center rounded-full"
				>
					<XIcon aria-hidden className="size-5" />
				</button>
			</div>
			<ul className="mt-2">
				{station.elevators.map((elevator) => (
					<li
						key={elevator.id}
						className="flex min-h-14 items-center gap-3 py-2"
					>
						<StatusGlyph state={elevator.state} size={20} />
						<span className="min-w-0 flex-1">
							<span className="block text-[15px] leading-5 font-medium">
								{elevator.direction || elevator.situation || "Elevator"}
							</span>
							{/* Tells apart elevators that share a direction. */}
							{elevator.direction && elevator.situation && (
								<span className="text-caption text-muted-foreground line-clamp-2">
									{elevator.situation}
								</span>
							)}
							<span
								className={cn(
									"text-caption block font-medium",
									elevator.state === "out_of_service"
										? "text-danger"
										: "text-muted-foreground",
								)}
							>
								{ELEVATOR_STATES[elevator.state].label}
							</span>
						</span>
					</li>
				))}
			</ul>
		</section>
	);
}

const stationText = (text: string) =>
	text.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export function ExploreScreen() {
	const container = useRef<HTMLDivElement>(null);
	// The live map for async callbacks: undefined once the map is removed.
	const mapRef = useRef<maplibregl.Map>(undefined);
	const lastPin = useRef<HTMLButtonElement>(null);
	const sheet = useRef<HTMLElement>(null);
	// Set once the user pans or picks a station: a late location answer is then ignored.
	const movedOn = useRef(false);
	const [map, setMap] = useState<maplibregl.Map>();
	const [search, setSearch] = useState("");
	const [selectedId, setSelectedId] = useState<string>();
	const [bounds, setBounds] = useState<maplibregl.LngLatBounds>();
	const [userPosition, setUserPosition] = useState<[number, number]>();
	const { data, isPending, isError } = useQuery(elevatorsQueryOptions);
	const stations = useMemo(
		() => toStations(data?.elevators ?? []),
		[data?.elevators],
	);
	const term = stationText(search);
	const selected = stations.find((station) => station.id === selectedId);
	const inView = useMemo(
		() =>
			(data?.elevators ?? [])
				.filter(
					({ location }) =>
						bounds?.contains([location.lon, location.lat]) ?? false,
				)
				.sort(byUrgency),
		[bounds, data?.elevators],
	);

	// A refetch can drop the open station. Its pin is gone with it, so focus
	// goes to the sheet rather than falling to the page.
	useEffect(() => {
		if (!selectedId || !data || selected) return;
		setSelectedId(undefined);
		if (document.activeElement === document.body) {
			sheet.current?.focus({ preventScroll: true });
		}
	}, [selectedId, data, selected]);

	useEffect(() => {
		const element = container.current;
		if (!element) return;
		const instance = new maplibregl.Map({
			container: element,
			style: MAP_STYLE_URL,
			center: CHATELET,
			zoom: LABELS_MIN_ZOOM,
			dragRotate: false,
			pitchWithRotate: false,
			touchPitch: false,
			maxPitch: 0,
			attributionControl: false,
		});
		// Bottom left, so it never runs under the locate button.
		instance.addControl(
			new maplibregl.AttributionControl({
				compact: true,
				customAttribution: "Île-de-France Mobilités",
			}),
			"bottom-left",
		);
		instance.touchZoomRotate.disableRotation();
		instance.keyboard.disableRotation();
		instance.on("movestart", (event) => {
			if (event.originalEvent) movedOn.current = true;
		});
		instance.on("load", () => {
			warmUpStyle(instance);
			// maplibre opens the compact attribution until the first drag; on a
			// phone it covers two lines of map, so start on the (i) button.
			const credit = element.querySelector(".maplibregl-compact-show");
			credit?.classList.remove("maplibregl-compact-show");
			credit?.removeAttribute("open");
		});
		const showLabels = () => {
			element.setAttribute(
				"data-labels",
				String(instance.getZoom() >= LABELS_MIN_ZOOM),
			);
		};
		showLabels();
		instance.on("zoom", showLabels);
		// Once per move, not per frame: the list filters every elevator.
		const updateBounds = () => setBounds(instance.getBounds());
		updateBounds();
		instance.on("moveend", updateBounds);
		mapRef.current = instance;
		setMap(instance);
		// Stays on Châtelet when location is refused or unavailable.
		centerOnUser(
			() => (movedOn.current ? undefined : mapRef.current),
			setUserPosition,
		);
		return () => {
			mapRef.current = undefined;
			instance.remove();
		};
	}, []);

	const closeStation = () => {
		setSelectedId(undefined);
		lastPin.current?.focus();
	};

	return (
		<div className="relative flex min-h-0 flex-1 flex-col">
			{/* First in the DOM so the keyboard reaches it before hundreds of pins. */}
			<section
				ref={sheet}
				tabIndex={-1}
				aria-label="Explore"
				className="bg-surface shadow-sheet rounded-t-sheet relative z-10 order-2 -mt-6 max-h-[50%] shrink-0 overflow-y-auto pb-6 outline-none"
			>
				<div aria-hidden className="flex justify-center pt-1.5 pb-1">
					<span className="h-[5px] w-9 rounded-full bg-[#d9cfc3]" />
				</div>
				<header className="flex items-start justify-between gap-3 px-5 pb-3">
					<h1 className="font-display pt-3 text-[2.25rem] leading-[2.375rem]">
						Explore.
					</h1>
					<ProfileButton />
				</header>
				{isError && (
					<p role="alert" className="text-caption text-danger px-5">
						Elevator states are unavailable right now.
					</p>
				)}
				{selected && (
					<StationPanel
						key={selected.id}
						station={selected}
						onClose={closeStation}
					/>
				)}
				<div className={cn("px-4", selected && "pt-4")}>
					<label className="ui-field flex h-12 items-center gap-2 rounded-full px-4 focus-within:ring-2">
						<MagnifyingGlassIcon aria-hidden className="size-5" />
						<input
							className="min-w-0 flex-1 outline-none"
							type="search"
							aria-label="Find a station"
							placeholder="Find a station"
							value={search}
							onChange={(event) => setSearch(event.target.value)}
						/>
					</label>
				</div>
				<ElevatorConditions
					// A new view starts on the first rows again.
					key={bounds?.toString()}
					searching={Boolean(term)}
					elevators={
						term
							? (data?.elevators ?? [])
									.filter((e) => stationText(e.stationName).includes(term))
									.sort(byUrgency)
							: inView
					}
					isPending={isPending}
					isError={isError}
				/>
			</section>

			<div className="relative order-1 grid min-h-0 flex-1">
				<MapLegend
					className="absolute top-3 left-3 z-20"
					showUserLocation={userPosition !== undefined}
				/>
				{isPending && (
					<p
						role="status"
						className="ui-raised text-caption absolute top-3 right-14 z-20 flex h-11 items-center gap-1.5 rounded-full px-3.5 font-semibold"
					>
						<SpinnerGapIcon aria-hidden className="size-4 animate-spin" />
						Loading elevators
					</p>
				)}
				{map && (
					<button
						type="button"
						aria-label="Center on my location"
						onClick={() => {
							movedOn.current = false;
							centerOnUser(
								() => (movedOn.current ? undefined : mapRef.current),
								setUserPosition,
								() => toast.error("Your location is unavailable."),
							);
						}}
						className="pressable ui-raised text-foreground hover:bg-secondary absolute right-3 bottom-[66px] z-20 flex size-12 items-center justify-center rounded-full"
					>
						<CrosshairIcon aria-hidden className="size-[18px]" />
					</button>
				)}
				{/* maplibre makes its container position: relative, the grid cell gives it its size. */}
				{/* The sheet covers the bottom 24 px of the map: lift the attribution above it. */}
				<div
					ref={container}
					className="group/map [&_.maplibregl-ctrl-bottom-left]:mb-6 [&_.maplibregl-ctrl-bottom-left]:max-w-[calc(100%-76px)]"
				/>
			</div>

			{map && userPosition && (
				<MapMarker map={map} position={userPosition} zIndex={0}>
					<div
						role="img"
						aria-label="Your location"
						className="pointer-events-none"
					>
						<UserLocationDot />
					</div>
				</MapMarker>
			)}

			{map &&
				stations.map((station) => (
					<MapMarker
						key={station.id}
						map={map}
						position={station.position}
						zIndex={station.id === selectedId ? 2 : 1}
					>
						<StationPin
							station={station}
							selected={station.id === selectedId}
							onOpen={(pin) => {
								lastPin.current = pin;
								movedOn.current = true;
								setSelectedId(station.id);
								// Keeps the pin in view once the panel makes the map shorter.
								map.easeTo({ center: station.position });
							}}
						/>
					</MapMarker>
				))}
		</div>
	);
}
