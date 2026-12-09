import { expect, test } from "vitest";

import { routeStops } from "./evidence";

test("an elevator with no step has no passage time instead of borrowing another", () => {
	const stops = routeStops({
		elevators: ["A", "B"],
		steps: [{ type: "elevator", elevatorId: "B", at: "2026-12-08T09:40:00Z" }],
	} as unknown as Parameters<typeof routeStops>[0]);
	expect(stops).toEqual([
		{ id: "A", at: null },
		{ id: "B", at: "2026-12-08T09:40:00Z" },
	]);
});
