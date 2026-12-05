import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { PlanScreen } from "@/features/plan/plan-screen";

// The plan lives in the URL, so Back from /routes finds it as it was.
const optional = <T extends z.ZodType>(schema: T) =>
	schema.optional().catch(undefined);

export const Route = createFileRoute("/_app/plan")({
	validateSearch: z.object({
		from: optional(z.string()),
		fromName: optional(z.string()),
		to: optional(z.string()),
		toName: optional(z.string()),
		mode: optional(z.enum(["departAt", "arriveBy"])),
		date: optional(z.string().regex(/^\d{4}-\d\d-\d\d$/)),
		time: optional(z.string().regex(/^\d\d:\d\d$/)),
	}),
	head: () => ({ meta: [{ title: "Plan a journey - Mira" }] }),
	component: PlanScreen,
});
