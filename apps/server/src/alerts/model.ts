import { z } from "zod";
import type { Elevator } from "../elevators/elevators";

const key = z.string().regex(/^[A-Za-z0-9_-]+$/);
const text = z.string().trim().min(1).max(200);
const timestamp = z.iso.datetime({ offset: true });
export const subscription = z.object({
	endpoint: z
		.url()
		.max(2048)
		.refine((raw) => {
			if (!URL.canParse(raw)) return false;
			const u = new URL(raw);
			return (
				u.protocol === "https:" &&
				!u.port &&
				!u.username &&
				!u.password &&
				!u.hash &&
				/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)$/.test(
					u.hostname,
				)
			);
		}),
	expirationTime: z.number().nullable().default(null),
	keys: z.object({
		auth: key.length(22),
		p256dh: key.length(87).startsWith("B"),
	}),
});
export const plan = z
	.object({
		id: z.uuid(),
		routeId: text,
		from: text,
		to: text,
		destination: text,
		departAt: timestamp,
		arriveAt: timestamp,
		arriveBy: timestamp.optional(),
		duration: z.int().positive().max(1440),
		ids: z.array(text).min(1).max(20),
	})
	.refine((p) => {
		const end = Date.parse(p.arriveAt);
		return (
			end > Date.now() &&
			end <= Date.now() + 31 * 86400000 &&
			end > Date.parse(p.departAt) &&
			end - Date.parse(p.departAt) <= 86400000
		);
	});
export type Plan = z.infer<typeof plan>;
export type Seen = { at: number; down: boolean };
export type Watch = { plan: Plan; seen: Map<string, Seen>; next: number };
export const start = (p: Plan) => Date.parse(p.departAt) - 6 * 3600000;
export function transition(
	previous: Seen | undefined,
	report: Pick<Elevator, "reportedAt" | "state"> | undefined,
	now: number,
) {
	if (!report || report.state === "no_recent_data") return;
	const at = Date.parse(report.reportedAt);
	if (
		!Number.isFinite(at) ||
		at > now ||
		now - at > 86400000 ||
		at <= (previous?.at ?? 0)
	)
		return;
	const down = report.state === "out_of_service";
	return { seen: { at, down }, notify: down !== (previous?.down ?? false) };
}
