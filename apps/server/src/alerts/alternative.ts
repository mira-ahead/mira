import {
	routeDependencies,
	routeStops,
	toCheck,
	weakReasons,
} from "../agent/review/evidence";
import { liveDeps } from "../agent/review/live-deps";
import type { Plan } from "./model";

export async function alternative(p: Plan, now: Date) {
	if (Date.parse(p.departAt) <= now.getTime()) return;
	const results = await Promise.allSettled([
		liveDeps.findRoutes(p.from, p.to, {
			arriveBy: new Date(p.arriveBy ?? p.arriveAt),
		}),
		liveDeps.findRoutes(p.from, p.to, { departAt: new Date(p.departAt) }),
	]);
	const routes = results.flatMap((r) =>
		r.status === "fulfilled" ? r.value : [],
	);
	const candidates = [...new Map(routes.map((r) => [r.id, r])).values()]
		.filter(
			(r) =>
				r.id !== p.routeId &&
				Date.parse(r.departAt) > now.getTime() &&
				routeDependencies(r).verified,
		)
		.sort((a, b) => Date.parse(a.arriveAt) - Date.parse(b.arriveAt));
	for (const route of candidates.slice(0, 5)) {
		const stops = routeStops(route);
		const known = stops.flatMap(({ id, at }) => (at ? [{ id, at }] : []));
		if (known.length !== stops.length) continue;
		if (known.length) {
			const [reports, forecasts] = await Promise.all([
				liveDeps.readElevators(
					known.map((s) => s.id),
					now,
				),
				liveDeps.readForecasts(known, now),
			]);
			if (
				!known.every(({ id, at }) => {
					const check = toCheck(
						id,
						at,
						reports.find((r) => r.id === id),
						forecasts.get(id),
					);
					return (
						check.state === "working" &&
						check.label === "likely_available" &&
						!weakReasons(check, now).length
					);
				})
			)
				continue;
		}
		return {
			id: route.id,
			departAt: route.departAt,
			minutes: route.durationMin - p.duration,
		};
	}
	return undefined;
}
