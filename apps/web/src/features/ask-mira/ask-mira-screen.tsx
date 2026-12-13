import { Button } from "@mira/ui/components/button";
import {
	MessageScroller,
	MessageScrollerButton,
	MessageScrollerContent,
	MessageScrollerItem,
	MessageScrollerProvider,
	MessageScrollerViewport,
} from "@mira/ui/components/message-scroller";
import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react";
import { useState } from "react";

import { ScreenHeader } from "@/components/shell/screen-header";
import { getJourney, useJourneys } from "@/features/journeys/store";
import { previousRouteLabel } from "@/features/journeys/switched-routes";
import { hasKeptPlan } from "@/features/journeys/watch";
import { useApiStatus } from "./api/get-api-status";
import { CHAT_STATUS } from "./chat-status";
import { ChatComposer } from "./components/chat-composer";
import { ChatError } from "./components/chat-error";
import {
	AssistantMessage,
	TypingIndicator,
	UserMessage,
} from "./components/chat-messages";
import { ChatSuggestions } from "./components/chat-suggestions";
import { JourneyCheckIntro } from "./components/journey-check-intro";
import { JourneyChip } from "./components/journey-chip";
import { JourneyReviewCard } from "./components/journey-review-card";
import { messageText, useMiraChat } from "./hooks/use-mira-chat";
import { buildJourneyAttachment } from "./journey-context";
import { reviewCard } from "./review-card";
import { reviewPrefill } from "./review-question";

const attachmentOf = (journeyId: string) =>
	buildJourneyAttachment(getJourney(journeyId), {
		previousLabel: previousRouteLabel(journeyId),
		kept: hasKeptPlan(journeyId),
	});

export function AskMiraScreen({
	journeyId,
	elevatorId,
	review,
}: {
	journeyId?: string;
	elevatorId?: string;
	review?: boolean;
}) {
	const chat = useMiraChat();
	const lastMessage = chat.messages.at(-1);
	// Re-render when the saved journey changes, so the chip never shows a stale plan.
	useJourneys();
	// Only the deep link from a journey attaches one; removing the chip detaches it
	// for the rest of this conversation without touching the saved journey.
	const [detachedId, setDetachedId] = useState<string | null>(null);
	const attachedId = journeyId && journeyId !== detachedId ? journeyId : null;
	const attachment = attachedId ? attachmentOf(attachedId) : null;
	// Read again at send time so a request never carries a stale snapshot.
	const sendOptions = () => {
		const current = attachedId ? attachmentOf(attachedId) : null;
		return current?.status === "attached"
			? { journeyContext: current.context, journeyId: attachedId ?? undefined }
			: {};
	};
	const prefill = lastMessage ? "" : reviewPrefill(review, attachment);
	const apiStatus = useApiStatus();
	const elevatorQuestion = elevatorId
		? `What is the latest report for elevator ${elevatorId}?`
		: "";

	const announcement = (() => {
		if (chat.isWaitingForFirstToken) return "Mira is thinking";
		if (chat.status === CHAT_STATUS.STREAMING) return "Mira is answering";
		if (
			chat.status === CHAT_STATUS.READY &&
			lastMessage?.role === "assistant"
		) {
			return `Mira said: ${messageText(lastMessage)}`;
		}
		return "";
	})();

	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<ScreenHeader
				title="Ask Mira"
				backTo={journeyId || elevatorId ? "/journeys" : undefined}
				subtitle={apiStatus === "mock" ? "Simulated replies" : undefined}
				actions={
					chat.messages.length > 0 && (
						<Button
							variant="ghost"
							size="icon"
							aria-label="New conversation"
							onClick={() => void chat.reset()}
						>
							<ArrowCounterClockwiseIcon className="size-[18px]" />
						</Button>
					)
				}
			/>

			<MessageScrollerProvider>
				<MessageScroller className="flex-1">
					<MessageScrollerViewport>
						<MessageScrollerContent
							aria-label="Conversation with Mira"
							aria-live="off"
							className="gap-5 px-5 pt-4 pb-5"
						>
							{chat.messages.length === 0 && (
								<MessageScrollerItem>
									{elevatorQuestion ? (
										<p className="font-display text-xl">
											Ask about elevator {elevatorId}
										</p>
									) : prefill && attachment?.status === "attached" ? (
										<JourneyCheckIntro
											chip={attachment.chip}
											question={prefill}
											onSend={() => {
												void chat.send(prefill, sendOptions());
											}}
										/>
									) : (
										<ChatSuggestions
											onPick={(text) => void chat.send(text, sendOptions())}
										/>
									)}
								</MessageScrollerItem>
							)}

							{chat.messages.map((message, index) => {
								const text = messageText(message);
								if (message.role === "user") {
									return (
										<MessageScrollerItem key={message.id} scrollAnchor>
											<UserMessage text={text} />
										</MessageScrollerItem>
									);
								}
								const reviewedId = chat.journeyIdOf(index);
								const reviewed = reviewedId ? attachmentOf(reviewedId) : null;
								const chip =
									reviewed?.status === "attached" ? reviewed.chip : null;
								const found = reviewCard(message, {
									currentRoute: chip?.routeLabel,
								});
								// An alternative with no journey to open it in stays plain text.
								const card = found?.alternative && !reviewedId ? null : found;
								if (!text && !card) return null;
								return (
									<MessageScrollerItem key={message.id}>
										<AssistantMessage
											verdict={
												card ? (
													<JourneyReviewCard
														card={card}
														journeyId={reviewedId}
														journeyTitle={chip?.title}
													/>
												) : undefined
											}
											isStreaming={
												chat.status === CHAT_STATUS.STREAMING &&
												message === lastMessage
											}
										>
											{text}
										</AssistantMessage>
									</MessageScrollerItem>
								);
							})}

							{chat.isWaitingForFirstToken && (
								<MessageScrollerItem>
									<TypingIndicator />
								</MessageScrollerItem>
							)}

							{chat.error && (
								<MessageScrollerItem>
									<ChatError
										error={chat.error}
										apiStatus={apiStatus}
										onRetry={() => void chat.retry(sendOptions())}
									/>
								</MessageScrollerItem>
							)}
						</MessageScrollerContent>
					</MessageScrollerViewport>
					<MessageScrollerButton />
				</MessageScroller>
			</MessageScrollerProvider>

			<p role="status" className="sr-only">
				{announcement}
			</p>

			<div className="shrink-0 px-4 pt-1 pb-3">
				<ChatComposer
					key={`${elevatorId}:${attachedId}:${prefill !== ""}`}
					isBusy={chat.isBusy}
					placeholder="Ask Mira anything…"
					initialValue={prefill || elevatorQuestion}
					onSend={(text) => void chat.send(text, sendOptions())}
					onStop={() => void chat.stop()}
					attachment={
						attachment?.status === "attached" ? (
							<JourneyChip
								chip={attachment.chip}
								onRemove={() => setDetachedId(attachedId)}
							/>
						) : attachment ? (
							<p
								role="status"
								className="text-caption text-muted-foreground mb-2 px-1"
							>
								That journey can't be read on this device, so Mira won't see it.
							</p>
						) : null
					}
				/>
			</div>
		</div>
	);
}
