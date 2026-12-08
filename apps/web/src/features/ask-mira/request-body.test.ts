import { Chat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { expect, test, vi } from "vitest";

const journeyContext = { origin: "A" };

const post = async (options?: { body: object }) => {
	const fetch = vi.fn(async () => new Response("", { status: 400 }));
	const chat = new Chat<UIMessage>({
		transport: new DefaultChatTransport({ api: "http://x/ai", fetch }),
	});
	await chat.sendMessage({ text: "hi" }, options);
	const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
	return JSON.parse(String(init.body));
};

test("sends journeyContext with a request only when it is given", async () => {
	expect(await post({ body: { journeyContext } })).toMatchObject({
		journeyContext,
	});
	expect(await post()).not.toHaveProperty("journeyContext");
});
