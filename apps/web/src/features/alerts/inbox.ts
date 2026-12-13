import type { SavedJourney } from "../journeys/store";
export type Notice = {
	id: string;
	journeyId: string;
	routeId: string;
	station: string;
	destination: string;
	reportedAt: string;
	received: number;
	read: boolean;
	down: boolean;
	end: number;
	alternative: { minutes: number; id: string; departAt: string } | null;
};
export const inbox = () => caches.open("mira-notifications-v1");
export async function readInbox() {
	const cache = await inbox();
	const keys = (await cache.keys()).filter((r) =>
		new URL(r.url).pathname.startsWith("/inbox/"),
	);
	const items = await Promise.all(
		keys.map(
			async (r) =>
				(await cache.match(r))?.json() as Promise<Notice | undefined>,
		),
	);
	return items
		.filter((n): n is Notice => !!n)
		.sort((a, b) => b.received - a.received);
}
export async function markRead(n: Notice) {
	await (await inbox()).put(
		`/inbox/${encodeURIComponent(n.id)}`,
		Response.json({ ...n, read: true }),
	);
}
export function destination(
	n: Notice,
	j: SavedJourney | undefined,
	now: number,
) {
	if (!j) return "This journey is no longer saved.";
	if (Date.parse(j.arriveAt) <= now) return "This journey has ended.";
	if ((j.route as { id: string }).id !== n.routeId)
		return "You’ve changed routes since this report.";
	return null;
}

export function noticeLink(n: Notice) {
	const params = { journeyId: n.journeyId };
	if (n.down && n.alternative)
		return {
			to: "/journeys/$journeyId/recommendation",
			params,
			search: {
				alternative: n.alternative.id,
				departAt: n.alternative.departAt,
			},
		} as const;
	return { to: "/journeys/$journeyId", params } as const;
}
