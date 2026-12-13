import { useSyncExternalStore } from "react";

import type { Route } from "./alert-rule";
import { forgetSwitch } from "./switched-routes";

// Full itineraries stay local. Opted-in monitoring uses a limited route summary.
const KEY = "mira.journeys";

export type SavedJourney = {
	id: string; // crypto.randomUUID()
	from: { id: string; name: string };
	to: { id: string; name: string };
	departAt: string;
	arriveAt: string; // ISO
	arriveBy?: string; // Original arrival deadline, independent of the selected route.
	route: unknown; // a Route from GET /routes, as returned
	savedAt: string;
};

const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cached: SavedJourney[] = [];

function read(): string | null {
	try {
		return localStorage.getItem(KEY);
	} catch {
		return null;
	}
}

// Same array while the stored string is unchanged, as useSyncExternalStore requires.
export function listJourneys(): SavedJourney[] {
	const raw = read();
	if (raw !== cachedRaw) {
		cachedRaw = raw;
		try {
			const parsed: unknown = raw ? JSON.parse(raw) : [];
			cached = Array.isArray(parsed) ? parsed : [];
		} catch {
			cached = [];
		}
	}
	return cached;
}

function write(journeys: SavedJourney[]) {
	localStorage.setItem(KEY, JSON.stringify(journeys));
	for (const listener of listeners) listener();
	if (typeof window !== "undefined")
		window.dispatchEvent(new Event("mira-journeys"));
}

export function getJourney(id: string): SavedJourney | undefined {
	return listJourneys().find((journey) => journey.id === id);
}

export function saveJourney(
	j: Omit<SavedJourney, "id" | "savedAt">,
): SavedJourney {
	const journey: SavedJourney = {
		...j,
		id: crypto.randomUUID(),
		savedAt: new Date().toISOString(),
	};
	write([...listJourneys(), journey]);
	return journey;
}

export function changeRoute(journey: SavedJourney, route: Route) {
	const current = getJourney(journey.id);
	if (
		!current ||
		current.departAt !== journey.departAt ||
		(current.route as Route).id !== (journey.route as Route).id
	)
		return false;
	write(
		listJourneys().map((item) =>
			item.id === journey.id
				? { ...item, route, departAt: route.departAt, arriveAt: route.arriveAt }
				: item,
		),
	);
	return true;
}

export function deleteJourney(id: string): void {
	write(listJourneys().filter((journey) => journey.id !== id));
	forgetSwitch(id);
}

export function clearJourneys(): void {
	localStorage.removeItem(KEY);
	for (const listener of listeners) listener();
	if (typeof window !== "undefined")
		window.dispatchEvent(new Event("mira-journeys"));
}

function subscribe(listener: () => void) {
	listeners.add(listener);
	// Other tabs write through the storage event.
	window.addEventListener("storage", listener);
	return () => {
		listeners.delete(listener);
		window.removeEventListener("storage", listener);
	};
}

export function useJourneys(): SavedJourney[] {
	return useSyncExternalStore(subscribe, listJourneys, () => []);
}
