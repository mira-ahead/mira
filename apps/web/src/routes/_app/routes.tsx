import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { RoutesScreen } from "@/features/routes/routes-screen";

// Names only label the screen and the saved journey: a bad one is dropped, not an error.
const names = {
	from: z.string(),
	to: z.string(),
	fromName: z.string().optional().catch(undefined),
	toName: z.string().optional().catch(undefined),
};

export const Route = createFileRoute("/_app/routes")({
	validateSearch: z.union([
		z.object({ ...names, departAt: z.string() }),
		z.object({ ...names, arriveBy: z.string() }),
	]),
	head: () => ({ meta: [{ title: "Routes - Mira" }] }),
	component: RoutesRoute,
});

function RoutesRoute() {
	const { fromName, toName, ...query } = Route.useSearch();
	return <RoutesScreen query={query} fromName={fromName} toName={toName} />;
}
