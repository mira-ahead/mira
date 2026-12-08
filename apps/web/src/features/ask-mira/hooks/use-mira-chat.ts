import { Chat, useChat } from "@ai-sdk/react";
import type { UIMessage } from "ai";

import { chatTransport } from "../api/chat-transport";
import { CHAT_STATUS } from "../chat-status";
import type { JourneyContext } from "../journey-context";

const miraChat = new Chat<UIMessage>({ transport: chatTransport });

export function messageText(message: UIMessage) {
	return message.parts
		.map((part) => (part.type === "text" ? part.text : ""))
		.join("");
}

export type SendOptions = { journeyContext?: JourneyContext };

// Only sent while a journey is attached; a request without the key carries no journey.
const requestOptions = ({ journeyContext }: SendOptions) =>
	journeyContext ? { body: { journeyContext } } : undefined;

export function useMiraChat() {
	const {
		messages,
		status,
		error,
		sendMessage,
		regenerate,
		stop,
		setMessages,
		clearError,
	} = useChat({ chat: miraChat });

	const isBusy =
		status === CHAT_STATUS.SUBMITTED || status === CHAT_STATUS.STREAMING;
	const lastMessage = messages.at(-1);
	const isWaitingForFirstToken =
		status === CHAT_STATUS.SUBMITTED ||
		(status === CHAT_STATUS.STREAMING &&
			lastMessage?.role === "assistant" &&
			messageText(lastMessage) === "");

	return {
		messages,
		status,
		error,
		isBusy,
		isWaitingForFirstToken,
		send: (text: string, options: SendOptions = {}) =>
			sendMessage({ text }, requestOptions(options)),
		retry: (options: SendOptions = {}) => regenerate(requestOptions(options)),
		stop,
		reset: async () => {
			await stop();
			clearError();
			setMessages([]);
		},
	};
}
