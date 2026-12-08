import { Hono } from "hono";

import { findElevator, listElevators } from "./elevators";

export const elevatorsRoutes = new Hono()
	.get("/elevators", async (c) =>
		c.json({ elevators: await listElevators(new Date()) }, 200),
	)
	.get("/elevators/:id", async (c) => {
		const elevator = await findElevator(c.req.param("id"), new Date());
		return elevator
			? c.json(elevator, 200)
			: c.json({ error: "elevator_not_found" as const }, 404);
	});
