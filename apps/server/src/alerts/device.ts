import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { findElevatorsByIds } from "../elevators/elevators";
import { alternative } from "./alternative";
import { canEncrypt, deliver, vapid } from "./delivery";
import { plan, start, subscription, transition, type Watch } from "./model";

const command = z.discriminatedUnion("action", [
	z.object({ action: z.literal("enable"), plan, subscription }),
	z.object({ action: z.literal("disable"), id: z.uuid() }),
	z.object({
		action: z.literal("status"),
		endpoint: z.string().max(2048).optional(),
	}),
]);
export type Device = {
	sub: z.infer<typeof subscription>;
	watches: Map<string, Watch>;
};
type DeviceStorage = {
	get(key: string): Promise<Device | undefined>;
	put(key: string, device: Device): Promise<void>;
	delete(key: string): Promise<boolean>;
	setAlarm(time: number): Promise<void>;
	deleteAlarm(): Promise<void>;
};
type Bindings = { ALERTS: DurableObjectNamespace };
export const alerts = new Hono<{ Bindings: Bindings }>()
	.get("/api/alerts", (c) => c.json({ key: vapid()?.publicKey ?? null }))
	.post("/api/alerts", bodyLimit({ maxSize: 16384 }), async (c) => {
		const token = c.req
			.header("Authorization")
			?.match(/^Bearer ([a-f0-9-]{36})$/)?.[1];
		if (!token || !z.uuidv4().safeParse(token).success)
			return c.body(null, 401);
		const parsed = command.safeParse(await c.req.json().catch(() => null));
		if (!parsed.success) return c.body(null, 400);
		if (
			parsed.data.action === "enable" &&
			!(await canEncrypt(parsed.data.subscription))
		)
			return c.body(null, 503);
		const ns = c.env.ALERTS;
		return ns.get(ns.idFromName(token)).fetch("https://device/", {
			method: "POST",
			body: JSON.stringify(parsed.data),
		});
	});

// One opaque capability per installation. Only the Worker can reach this object.
export class JourneyAlerts {
	private storage: DeviceStorage;
	constructor(ctx: { storage: DeviceStorage }) {
		this.storage = ctx.storage;
	}
	private async save(device: Device) {
		const { watches, sub } = device;
		const now = Date.now();
		for (const [id, w] of watches)
			if (Date.parse(w.plan.arriveAt) <= now) watches.delete(id);
		if (sub.expirationTime && sub.expirationTime <= now) watches.clear();
		if (!watches.size) {
			await Promise.all([
				this.storage.delete("device"),
				this.storage.deleteAlarm(),
			]);
			return;
		}
		const next = Math.min(
			sub.expirationTime ?? Number.POSITIVE_INFINITY,
			...Array.from(watches.values(), (w) =>
				Math.min(w.next, Date.parse(w.plan.arriveAt)),
			),
		);
		await Promise.all([
			this.storage.put("device", device),
			this.storage.setAlarm(next),
		]);
	}
	async fetch(request: Request) {
		const cmd = await request.json<z.infer<typeof command>>();
		let device = await this.storage.get("device");
		if (cmd.action === "enable") {
			if (
				cmd.subscription.expirationTime &&
				cmd.subscription.expirationTime <= Date.now()
			)
				return new Response(null, { status: 400 });
			device ??= { sub: cmd.subscription, watches: new Map() };
			device.sub = cmd.subscription;
			const prior = device.watches.get(cmd.plan.id);
			if (!prior && device.watches.size >= 20)
				return new Response(null, { status: 409 });
			if (prior?.plan.routeId !== cmd.plan.routeId)
				device.watches.set(cmd.plan.id, {
					plan: cmd.plan,
					next: Math.max(Date.now(), start(cmd.plan)),
					seen: new Map(),
				});
		}
		if (cmd.action === "disable") device?.watches.delete(cmd.id);
		if (device) await this.save(device);
		return Response.json({
			active: Array.from(device?.watches.values() ?? [], (w) => ({
				id: w.plan.id,
				routeId: w.plan.routeId,
			})),
			matched:
				cmd.action === "status" &&
				!!device &&
				device.sub.endpoint === cmd.endpoint,
		});
	}
	async alarm() {
		const device = await this.storage.get("device");
		if (!device) return;
		const now = new Date();
		if (device.sub.expirationTime && device.sub.expirationTime <= +now)
			return this.save(device);
		const due = Array.from(device.watches.values()).filter(
			(w) => w.next <= +now && Date.parse(w.plan.arriveAt) > +now,
		);
		if (!due.length) return this.save(device);
		// Schedule a fallback before external I/O, including provider downtime.
		await this.storage.setAlarm(
			Math.min(+now + 120000, ...due.map((w) => Date.parse(w.plan.arriveAt))),
		);
		const reports = await findElevatorsByIds(
			[...new Set(due.flatMap((w) => w.plan.ids))],
			now,
		).catch(() => null);
		if (!reports) return;
		for (const w of due) {
			const p = w.plan;
			w.next = +now + 600000;
			let comparison: ReturnType<typeof alternative> | undefined;
			for (const report of reports) {
				if (!p.ids.includes(report.id)) continue;
				const change = transition(w.seen.get(report.id), report, +now);
				if (!change) continue;
				if (change.notify) {
					if (change.seen.down) comparison ??= alternative(p, now);
					const option = change.seen.down
						? await comparison?.catch(() => null)
						: null;
					// Opt-out and route changes can interleave with network calls.
					const current = await this.storage.get("device");
					if (current?.watches.get(p.id)?.plan.routeId !== p.routeId) break;
					const result = await deliver(current.sub, {
						id: [p.id, p.routeId, report.id, change.seen.at].join(":"),
						journeyId: p.id,
						routeId: p.routeId,
						destination: p.destination,
						station: report.stationName,
						reportedAt: report.reportedAt,
						down: change.seen.down,
						end: Date.parse(p.arriveAt),
						alternative: option ?? null,
					}).catch(() => "retry");
					if (result === "gone") {
						const latest = await this.storage.get("device");
						if (latest?.sub.endpoint === current.sub.endpoint) {
							latest.watches.clear();
							await this.save(latest);
						}
						return;
					}
					if (result !== "sent") {
						w.next = +now + 120000;
						continue;
					}
				}
				w.seen.set(report.id, change.seen);
			}
			const latest = await this.storage.get("device");
			if (!latest) return;
			if (latest.watches.get(p.id)?.plan.routeId === p.routeId)
				latest.watches.set(p.id, w);
			await this.save(latest);
		}
	}
}
