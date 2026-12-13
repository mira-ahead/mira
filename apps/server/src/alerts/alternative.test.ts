import { expect, test, vi } from "vitest";
import { alternative } from "./alternative";

const { search } = vi.hoisted(() => ({ search: vi.fn() }));
vi.mock("../agent/review/live-deps", () => ({
	liveDeps: {
		findRoutes: search,
		readElevators: async () => [],
		readForecasts: async () => new Map(),
	},
}));
test("quotes actual duration for a verified route only", async () => {
	const now = new Date();
	const departAt = new Date(+now + 600000).toISOString();
	const arriveAt = new Date(+now + 1800000).toISOString();
	const p = {
		id: "j",
		routeId: "original",
		ids: ["lift"],
		from: "a",
		to: "b",
		destination: "B",
		departAt,
		arriveAt,
		duration: 20,
	};
	const route = {
		id: "other",
		steps: [],
		elevators: [],
		durationMin: 27,
		departAt,
		arriveAt,
	};
	search.mockResolvedValue([
		route,
		{
			...route,
			id: "lift-route",
			steps: [{ type: "elevator", elevatorId: "lift", at: departAt }],
		},
	]);
	expect(await alternative(p, now)).toBeUndefined();
	search.mockResolvedValue([{ ...route, elevatorFree: true }]);
	expect(await alternative(p, now)).toEqual({
		id: "other",
		departAt,
		minutes: 7,
	});
	search.mockRejectedValue(new Error());
	expect(await alternative(p, now)).toBeUndefined();
});
