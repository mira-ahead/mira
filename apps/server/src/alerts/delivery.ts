import {
	buildPushPayload,
	type PushSubscription,
} from "@block65/webcrypto-web-push";
import { ENV } from "../env.server";
import type { alternative } from "./alternative";

export function vapid() {
	const {
		VAPID_PRIVATE_KEY: privateKey,
		VAPID_PUBLIC_KEY: publicKey,
		VAPID_SUBJECT: subject,
	} = ENV;
	return privateKey && publicKey && subject
		? { privateKey, publicKey, subject }
		: null;
}
// Validate both the browser key and VAPID pair before acknowledging a watch.
export async function canEncrypt(sub: PushSubscription) {
	const keys = vapid();
	if (!keys) return false;
	try {
		await buildPushPayload(
			{ data: "validation", options: { ttl: 1 } },
			sub,
			keys,
		);
		return true;
	} catch {
		return false;
	}
}
type Notice = {
	id: string;
	journeyId: string;
	routeId: string;
	destination: string;
	station: string;
	down: boolean;
	reportedAt: string;
	end: number;
	alternative: NonNullable<Awaited<ReturnType<typeof alternative>>> | null;
};
export async function deliver(sub: PushSubscription, data: Notice) {
	const keys = vapid();
	if (!keys) throw new Error("Missing push configuration");
	const expires = Math.min(data.end, Date.parse(data.reportedAt) + 86400000);
	const ttl = Math.min(900, Math.floor((expires - Date.now()) / 1000));
	if (ttl < 1) return;
	const init = await buildPushPayload(
		{ data, options: { ttl, urgency: "high" } },
		sub,
		keys,
	);
	const response = await fetch(sub.endpoint, {
		...init,
		// Workers reject redirect: "error"; a 3xx then fails the ok check below.
		redirect: "manual",
		signal: AbortSignal.timeout(8000),
	});
	if (response.status === 410 || response.status === 404) return "gone";
	if (!response.ok) throw new Error("Push failed");
	return "sent";
}
