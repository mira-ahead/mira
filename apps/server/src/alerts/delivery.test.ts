import { createECDH, randomBytes } from "node:crypto";
import { afterEach, expect, test, vi } from "vitest";
import { canEncrypt, deliver } from "./delivery";

const { config } = vi.hoisted(() => ({
	config: {
		VAPID_PRIVATE_KEY: "",
		VAPID_PUBLIC_KEY: "",
		VAPID_SUBJECT: "mailto:dev@example.org",
	},
}));
vi.mock("../env.server", () => ({ ENV: config }));
afterEach(() => vi.unstubAllGlobals());
test("validates keys and sends encrypted VAPID requests with bounded TTL", async () => {
	const ec = createECDH("prime256v1");
	config.VAPID_PUBLIC_KEY = ec.generateKeys().toString("base64url");
	config.VAPID_PRIVATE_KEY = Buffer.from(
		ec.getPrivateKey().toString("hex").padStart(64, "0"),
		"hex",
	).toString("base64url");
	const sub = {
		endpoint: "https://fcm.googleapis.com/fcm/send/example",
		expirationTime: null,
		keys: {
			auth: randomBytes(16).toString("base64url"),
			p256dh: ec.generateKeys().toString("base64url"),
		},
	};
	expect(await canEncrypt(sub)).toBe(true);
	expect(
		await canEncrypt({ ...sub, keys: { ...sub.keys, p256dh: "invalid" } }),
	).toBe(false);
	const send = vi.fn().mockResolvedValue(new Response(null, { status: 410 }));
	vi.stubGlobal("fetch", send);
	const result = await deliver(sub, {
		id: "a",
		journeyId: "b",
		routeId: "r",
		destination: "Saint-Lazare",
		station: "Châtelet",
		down: true,
		reportedAt: new Date().toISOString(),
		end: Date.now() + 60000,
		alternative: null,
	});
	expect(result).toBe("gone");
	const init = send.mock.calls[0]?.[1];
	expect(init.headers.authorization).toMatch(/^vapid /);
	expect(init.headers["content-encoding"]).toBe("aes128gcm");
	expect(Number(init.headers.ttl)).toBeLessThanOrEqual(60);
	expect(new TextDecoder().decode(init.body)).not.toContain("Saint-Lazare");
	expect(init.redirect).toBe("manual");
	send.mockResolvedValue(new Response(null, { status: 302 }));
	await expect(
		deliver(sub, {
			id: "c",
			journeyId: "b",
			routeId: "r",
			destination: "Saint-Lazare",
			station: "Châtelet",
			down: true,
			reportedAt: new Date().toISOString(),
			end: Date.now() + 60000,
			alternative: null,
		}),
	).rejects.toThrow("Push failed");
});
