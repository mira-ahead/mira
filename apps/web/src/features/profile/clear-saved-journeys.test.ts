import { QueryClient } from "@tanstack/react-query";
import { beforeEach, expect, test, vi } from "vitest";

import { listJourneys, saveJourney } from "../journeys/store";
import { clearSavedJourneys } from "./clear-saved-journeys";

beforeEach(() => {
	const items = new Map<string, string>();
	vi.stubGlobal("localStorage", {
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => items.set(key, value),
		removeItem: (key: string) => items.delete(key),
	});
});

const journey = {
	from: { id: "a", name: "Châtelet" },
	to: { id: "b", name: "Gare de Lyon" },
	departAt: "2026-12-06T08:11:00.000Z",
	arriveAt: "2026-12-06T08:30:00.000Z",
	route: { id: "14" },
};

test("removes saved journeys, kept alerts and cached watch results from the device", () => {
	const saved = saveJourney(journey);
	localStorage.setItem("mira.dismissed-alerts", `{"${saved.id}:e1":"high"}`);
	const queryClient = new QueryClient();
	queryClient.setQueryData(["journey-watch", saved.id], { checks: [] });
	queryClient.setQueryData(["elevators"], { elevators: [] });

	clearSavedJourneys(queryClient);

	expect(listJourneys()).toEqual([]);
	expect(localStorage.getItem("mira.journeys")).toBeNull();
	expect(localStorage.getItem("mira.dismissed-alerts")).toBeNull();
	expect(queryClient.getQueryData(["journey-watch", saved.id])).toBeUndefined();
	expect(queryClient.getQueryData(["elevators"])).toEqual({ elevators: [] });
});
