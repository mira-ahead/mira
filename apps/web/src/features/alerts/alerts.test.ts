import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
	destination,
	markRead,
	type Notice,
	noticeLink,
	readInbox,
} from "./inbox";
import { disable } from "./monitor";
import { limitation, subscribe } from "./subscription";

const permission = vi.fn();
const register = vi.fn();
const unsubscribe = vi.fn();
const request = vi.fn();
const entries = new Map<string, Response>();
beforeEach(() => {
	const manager = { getSubscription: async () => null, subscribe: register };
	vi.stubGlobal("window", globalThis);
	vi.stubGlobal("PushManager", {});
	vi.stubGlobal("Notification", {
		permission: "default",
		requestPermission: permission,
	});
	vi.stubGlobal("navigator", {
		onLine: true,
		userAgent: "Chrome",
		serviceWorker: {
			ready: Promise.resolve({ pushManager: manager }),
			getRegistration: async () => ({
				pushManager: { getSubscription: async () => ({ unsubscribe }) },
			}),
		},
	});
	vi.stubGlobal("fetch", request);
	vi.stubGlobal("localStorage", {
		setItem: vi.fn(),
		getItem: vi.fn(),
		removeItem: vi.fn(),
	});
	vi.stubGlobal("caches", {
		open: async () => ({
			keys: async () =>
				Array.from(entries.keys(), (k) => new Request(`https://mira.test${k}`)),
			put: async (k: string, r: Response) => entries.set(k, r),
			match: async (k: Request) =>
				entries.get(new URL(k.url).pathname)?.clone(),
			delete: async (k: string) => entries.delete(k),
		}),
	});
});
afterEach(() => {
	entries.clear();
	vi.unstubAllGlobals();
	vi.resetAllMocks();
});
test("denied, offline, unsupported and installation-required states never prompt", async () => {
	vi.stubGlobal("Notification", {
		permission: "denied",
		requestPermission: permission,
	});
	await expect(subscribe()).rejects.toThrow(/blocked/);
	vi.stubGlobal("navigator", { onLine: false });
	expect(limitation()).toMatch(/offline/);
	vi.stubGlobal("navigator", { onLine: true, userAgent: "Chrome" });
	expect(limitation()).toMatch(/browser/);
	vi.stubGlobal("navigator", { onLine: true, userAgent: "iPhone" });
	vi.stubGlobal("matchMedia", () => ({ matches: false }));
	expect(limitation()).toMatch(/Home Screen/);
	expect(permission).not.toHaveBeenCalled();
});
test("asks only on opt-in, creates subscription, removes it on last cancellation", async () => {
	expect(limitation()).toBeNull();
	expect(permission).not.toHaveBeenCalled();
	permission.mockResolvedValue("granted");
	request.mockResolvedValueOnce(Response.json({ key: "key" }));
	register.mockResolvedValue({ endpoint: "push" });
	await expect(subscribe()).resolves.toEqual({ endpoint: "push" });
	expect(register).toHaveBeenCalledWith({
		userVisibleOnly: true,
		applicationServerKey: "key",
	});
	request.mockResolvedValueOnce(Response.json({ active: [] }));
	unsubscribe.mockResolvedValue(true);
	await disable("id");
	expect(unsubscribe).toHaveBeenCalledOnce();
});
test("network failure prevents registration", async () => {
	permission.mockResolvedValue("granted");
	request.mockRejectedValue(new Error("offline"));
	await expect(subscribe()).rejects.toThrow();
	expect(register).not.toHaveBeenCalled();
});
test("newest first, read state persists and obsolete deep links explain why", async () => {
	const item: Notice = {
		id: "id",
		journeyId: "j",
		routeId: "14",
		down: true,
		read: false,
		received: 2,
		reportedAt: new Date().toISOString(),
		station: "A",
		destination: "B",
		end: 10,
		alternative: null,
	};
	expect(noticeLink(item).to).toBe("/journeys/$journeyId");
	expect(
		noticeLink({
			...item,
			alternative: { id: "bus", departAt: "time", minutes: 7 },
		}),
	).toEqual({
		to: "/journeys/$journeyId/recommendation",
		params: { journeyId: "j" },
		search: { alternative: "bus", departAt: "time" },
	});
	entries.set(
		"/inbox/old",
		Response.json({ ...item, id: "old", received: 1, read: true }),
	);
	entries.set("/inbox/id", Response.json(item));
	expect((await readInbox()).map((i) => i.read)).toEqual([false, true]);
	await markRead(item);
	expect((await readInbox()).every((i) => i.read)).toBe(true);
	const place = { name: "a", id: "a" };
	const j = {
		id: "j",
		from: place,
		to: place,
		route: { id: "14" },
		savedAt: "",
		departAt: "",
		arriveAt: new Date(10).toISOString(),
	};
	expect(destination(item, undefined, 0)).toMatch(/no longer/);
	expect(destination(item, j, 10)).toMatch(/ended/);
	expect(destination(item, j, 1)).toBeNull();
	expect(destination(item, { ...j, route: { id: "new" } }, 1)).toMatch(
		/changed/,
	);
});
test("a push service failure explains what to check", async () => {
	permission.mockResolvedValue("granted");
	request.mockResolvedValueOnce(Response.json({ key: "key" }));
	register.mockRejectedValue(
		new DOMException("push service error", "AbortError"),
	);
	vi.spyOn(console, "warn").mockImplementation(() => undefined);
	await expect(subscribe()).rejects.toThrow(/push services are enabled/);
});
