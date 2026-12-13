import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { alerts, type Device, JourneyAlerts } from "./device";
import { subscription, transition } from "./model";

const { query, push } = vi.hoisted(() => ({ query: vi.fn(), push: vi.fn() }));
vi.mock("../elevators/elevators", () => ({ findElevatorsByIds: query }));
vi.mock("./alternative", () => ({ alternative: async () => null }));
vi.mock("./delivery", () => ({ deliver: push, vapid: () => null }));

const now = Date.now();
const iso = (minutes: number) => new Date(now + minutes * 60000).toISOString();
const plan = {
	id: crypto.randomUUID(),
	ids: ["a"],
	routeId: "14",
	departAt: iso(30),
	arriveAt: iso(60),
};
const sub = {
	endpoint: "https://fcm.googleapis.com/fcm/send/id",
	keys: { auth: "a".repeat(22), p256dh: "B".repeat(87) },
	expirationTime: null,
};
function fixture() {
	let value: Device | undefined;
	const storage = {
		get: async () => structuredClone(value),
		put: async (_: string, v: Device) => {
			value = structuredClone(v);
		},
		delete: async () => {
			value = undefined;
			return true;
		},
		setAlarm: vi.fn(),
		deleteAlarm: vi.fn(),
	};
	const device = new JourneyAlerts({ storage });
	const send = (action: string) =>
		device.fetch(
			new Request("https://device/", {
				method: "POST",
				body: JSON.stringify({ action, id: plan.id, plan, subscription: sub }),
			}),
		);
	return { device, send, storage };
}
beforeEach(() => {
	vi.useFakeTimers();
	vi.setSystemTime(now);
	push.mockResolvedValue("sent");
});
afterEach(() => {
	vi.useRealTimers();
	vi.resetAllMocks();
});
test("only newer observed transitions notify, never missing, stale or future evidence", () => {
	const previous = { at: now - 120000, down: true };
	expect(transition(previous, undefined, now)).toBeUndefined();
	for (const minutes of [-1500, -3, 1])
		expect(
			transition(previous, { state: "working", reportedAt: iso(minutes) }, now),
		).toBeUndefined();
	expect(
		transition(previous, { state: "no_recent_data", reportedAt: iso(0) }, now),
	).toBeUndefined();
	expect(
		transition(undefined, { state: "working", reportedAt: iso(0) }, now)
			?.notify,
	).toBe(false);
});
test("retries transport failures, deduplicates outage and sends one recovery", async () => {
	const { device, send, storage } = fixture();
	await send("enable");
	push.mockRejectedValueOnce(new Error());
	for (const [minute, state] of [
		[0, "out_of_service"],
		[2, "out_of_service"],
		[12, "out_of_service"],
		[22, "no_recent_data"],
		[32, "working"],
		[42, "working"],
	] as const) {
		vi.setSystemTime(now + minute * 60000);
		query.mockResolvedValue([
			{ id: "a", state, reportedAt: iso(minute === 2 ? 0 : minute) },
		]);
		await device.alarm();
	}
	expect(push.mock.calls.map((c) => c[1].down)).toEqual([true, true, false]);
	expect(push.mock.calls[0]?.[1].id).toBe(push.mock.calls[1]?.[1].id);
	vi.setSystemTime(now + 3600000);
	await device.alarm();
	expect(storage.deleteAlarm).toHaveBeenCalled();
	expect(await (await send("status")).json()).toMatchObject({ active: [] });
});
test("disable and permanent push errors remove monitoring", async () => {
	const { device, send } = fixture();
	await send("enable");
	await send("disable");
	await device.alarm();
	expect(query).not.toHaveBeenCalled();
	await send("enable");
	query.mockResolvedValue([
		{ id: "a", state: "out_of_service", reportedAt: iso(0) },
	]);
	push.mockResolvedValueOnce("gone");
	await device.alarm();
	expect(await (await send("status")).json()).toMatchObject({ active: [] });
});
test("rejects untrusted push destinations and missing capabilities", async () => {
	expect(subscription.safeParse(sub).success).toBe(true);
	for (const endpoint of [
		"invalid",
		"http://fcm.googleapis.com",
		"https://push.apple.com.example.org",
		"https://127.0.0.1",
	])
		expect(subscription.safeParse({ ...sub, endpoint }).success).toBe(false);
	expect((await alerts.request("/api/alerts", { method: "POST" })).status).toBe(
		401,
	);
});
test("no checks before the window, and cancellation wins during I/O", async () => {
	const { device, send, storage } = fixture();
	vi.setSystemTime(now - 7 * 3600000);
	await send("enable");
	await device.alarm();
	expect(storage.setAlarm).toHaveBeenLastCalledWith(
		Date.parse(plan.departAt) - 6 * 3600000,
	);
	expect(query).not.toHaveBeenCalled();
	vi.setSystemTime(now);
	query.mockImplementationOnce(async () => {
		await send("disable");
		return [{ id: "a", state: "out_of_service", reportedAt: iso(0) }];
	});
	await device.alarm();
	expect(push).not.toHaveBeenCalled();
	expect(await (await send("status")).json()).toMatchObject({ active: [] });
});
