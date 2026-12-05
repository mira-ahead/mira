import { beforeEach, expect, test, vi } from "vitest";

import { deleteJourney, getJourney, listJourneys, saveJourney } from "./store";

beforeEach(() => {
	const items = new Map<string, string>();
	vi.stubGlobal("localStorage", {
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => items.set(key, value),
	});
});

const journey = {
	from: { id: "a", name: "Châtelet" },
	to: { id: "b", name: "Gare de Lyon" },
	departAt: "2026-12-06T08:11:00.000Z",
	arriveAt: "2026-12-06T08:30:00.000Z",
	route: { id: "14" },
};

test("saves, reads back and deletes a journey on the device", () => {
	const saved = saveJourney(journey);
	expect(saved).toMatchObject(journey);
	expect(localStorage.getItem("mira.journeys")).toContain(saved.id);
	expect(getJourney(saved.id)).toEqual(saved);
	// Same array while storage is unchanged, as useSyncExternalStore requires.
	expect(listJourneys()).toBe(listJourneys());
	deleteJourney(saved.id);
	expect(listJourneys()).toEqual([]);
});

test("reads corrupted storage as no journeys", () => {
	localStorage.setItem("mira.journeys", "{oops");
	expect(listJourneys()).toEqual([]);
});
