import { useSyncExternalStore } from "react";
import type { Route } from "../journeys/alert-rule";
import { getJourney, type SavedJourney } from "../journeys/store";
import { elevatorDependencies } from "../routes/dependencies";
import { inbox } from "./inbox";
import { AlertsUnavailable, limitation, subscribe } from "./subscription";

const tokenKey = "mira.alerts.token";
const prefix = "mira.alerts.plan.";
type Status = {
	active?: boolean;
	busy?: boolean;
	// Where the switch heads while a request is in flight, so it can move at once.
	target?: "on" | "off";
	message?: string;
	pending?: boolean;
};
const states = new Map<string, Status>();
const listeners = new Set<() => void>();
function listen(fn: () => void) {
	listeners.add(fn);
	return () => {
		listeners.delete(fn);
	};
}
function update(id: string, state: Status) {
	states.set(id, state);
	for (const listener of listeners) listener();
}
export function useMonitor(id: string) {
	return useSyncExternalStore(listen, () => states.get(id));
}
async function send(body: object) {
	const response = await fetch("/api/alerts", {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Authorization: `Bearer ${localStorage.getItem(tokenKey)}`,
		},
		body: JSON.stringify(body),
		signal: AbortSignal.timeout(12000),
		keepalive: true,
	});
	if (!response.ok) throw new Error();
	return (await response.json()) as {
		active: { id: string; routeId: string }[];
		matched: boolean;
	};
}
function deviceLock<T>(task: () => Promise<T>) {
	return navigator.locks
		? navigator.locks.request("mira-alerts", task)
		: task();
}
async function remove(id: string) {
	localStorage.setItem(prefix + id, "off");
	await inbox()
		.then((cache) => cache.delete(`/monitor/${id}`))
		.catch(() => false);
	const result = await send({ action: "disable", id });
	localStorage.removeItem(prefix + id);
	if (!result.active.length && "serviceWorker" in navigator) {
		const registration = await navigator.serviceWorker.getRegistration();
		await (await registration?.pushManager?.getSubscription())
			?.unsubscribe()
			.catch(() => false);
	}
}
export async function disable(id: string) {
	update(id, { busy: true, target: "off" });
	try {
		await deviceLock(() => remove(id));
		update(id, {});
	} catch {
		update(id, {
			pending: true,
			message: "Couldn’t confirm cancellation. Reconnect and retry.",
		});
	}
}
export async function enable(j: SavedJourney, existing?: PushSubscription) {
	const route = j.route as Route;
	const deps = elevatorDependencies(route);
	if (!deps.verified || !deps.elevatorIds.length) return;
	update(j.id, { busy: true, target: "on" });
	try {
		// Keep the permission request in the original click gesture.
		const sub = existing ?? (await subscribe());
		await deviceLock(async () => {
			if (!localStorage.getItem(tokenKey))
				localStorage.setItem(tokenKey, crypto.randomUUID());
			const key = prefix + j.id;
			try {
				const cache = await inbox();
				await cache.put(`/monitor/${j.id}`, new Response(route.id));
				const result = await send({
					action: "enable",
					subscription: sub.toJSON(),
					plan: {
						id: j.id,
						routeId: route.id,
						from: j.from.id,
						to: j.to.id,
						destination: j.to.name,
						departAt: j.departAt,
						arriveAt: j.arriveAt,
						arriveBy: j.arriveBy,
						duration: route.durationMin,
						ids: deps.elevatorIds,
					},
				});
				if (
					!result.active.some((a) => a.id === j.id && a.routeId === route.id) ||
					(getJourney(j.id)?.route as Route | undefined)?.id !== route.id ||
					Notification.permission !== "granted"
				)
					throw new Error();
				localStorage.setItem(key, route.id);
				update(j.id, { active: true });
			} catch {
				await remove(j.id);
				throw new Error();
			}
		});
	} catch (error) {
		update(j.id, {
			message:
				limitation() ??
				(error instanceof AlertsUnavailable
					? error.message
					: "Couldn’t enable alerts. Try again or check here before leaving."),
		});
	}
}
async function sync() {
	if (!localStorage.getItem(tokenKey)) return;
	const ids = Object.keys(localStorage)
		.filter((k) => k.startsWith(prefix))
		.map((k) => k.slice(prefix.length));
	const valid: string[] = [];
	for (const id of ids) {
		if (states.get(id)?.busy) continue;
		const j = getJourney(id);
		const stored = localStorage.getItem(prefix + id);
		if (
			!j ||
			Date.parse(j.arriveAt) <= Date.now() ||
			stored === "off" ||
			!("Notification" in window) ||
			Notification.permission !== "granted"
		) {
			await disable(id);
			if (j && "Notification" in window && Notification.permission === "denied")
				update(id, { message: limitation() ?? undefined });
		} else if ((j.route as Route).id !== stored) {
			// A route change may reuse the current subscription but never prompt.
			const deps = elevatorDependencies(j.route as Route);
			update(id, { busy: true, target: "on" });
			const sub = await navigator.serviceWorker
				?.getRegistration()
				.then((r) => r?.pushManager.getSubscription())
				.catch(() => null);
			if (sub && deps.verified && deps.elevatorIds.length) await enable(j, sub);
			else await disable(id);
		} else valid.push(id);
	}
	if (!valid.length) return;
	try {
		const sub = await (
			await navigator.serviceWorker.getRegistration()
		)?.pushManager.getSubscription();
		const result = await send({ action: "status", endpoint: sub?.endpoint });
		for (const id of valid) {
			const stored = localStorage.getItem(prefix + id);
			if (states.get(id)?.busy || !stored || stored === "off") continue;
			if (
				sub &&
				result.matched &&
				result.active.some((a) => a.id === id && a.routeId === stored)
			) {
				await deviceLock(async () => {
					if (
						localStorage.getItem(prefix + id) !== stored ||
						states.get(id)?.busy
					)
						return;
					await (await inbox()).put(`/monitor/${id}`, new Response(stored));
					update(id, { active: true });
				});
			} else {
				await disable(id);
				update(id, {
					message: "Alerts stopped. Turn them on again to resume.",
				});
			}
		}
	} catch {
		for (const id of valid)
			if (!states.get(id)?.busy)
				update(id, {
					pending: true,
					message: "Can’t verify alerts. Reconnect to check or turn them off.",
				});
	}
}
export function observeAlerts() {
	const refresh = () => {
		void sync().catch(() => {});
	};
	window.addEventListener("online", refresh);
	window.addEventListener("focus", refresh);
	window.addEventListener("storage", (event) => {
		if (event.key?.startsWith(prefix) && event.newValue === "off") {
			update(event.key.slice(prefix.length), { pending: true });
			return;
		}
		if (event.key?.startsWith(prefix) && !event.newValue)
			update(event.key.slice(prefix.length), {});
		if (event.key?.startsWith(prefix) || event.key === "mira.journeys")
			refresh();
	});
	window.addEventListener("mira-journeys", refresh);
	if ("permissions" in navigator)
		void navigator.permissions
			.query({ name: "notifications" })
			.then((p) => p.addEventListener("change", refresh))
			.catch(() => {});
	refresh();
}
