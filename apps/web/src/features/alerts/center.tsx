import { cn } from "@mira/ui/lib/utils";
import {
	BellIcon,
	CheckCircleIcon,
	WarningCircleIcon,
	XIcon,
} from "@phosphor-icons/react";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { MiraAvatar } from "@/components/brand/mira-avatar";
import { ProfileButton } from "@/components/shell/profile-button";
import { getJourney } from "../journeys/store";
import { useJourneySheet } from "../journeys/use-journey-sheet";
import { formatWhen } from "../journeys/watch-status";
import {
	destination,
	markRead,
	type Notice,
	noticeLink,
	readInbox,
} from "./inbox";

function ago(time: number) {
	const min = Math.floor((Date.now() - time) / 60000);
	if (min < 1) return "Just now";
	if (min < 60) return `${min} min ago`;
	if (min < 1440) return `${Math.floor(min / 60)} hr ago`;
	return new Intl.RelativeTimeFormat("en").format(
		-Math.floor(min / 1440),
		"day",
	);
}
export function JourneyActions() {
	const [items, setItems] = useState<Notice[]>([]);
	const [message, setMessage] = useState("");
	const { editing, openSheet, dialogProps, closeSheet } =
		useJourneySheet<"notifications">();
	const bell = useRef<HTMLButtonElement>(null);
	const navigate = useNavigate();
	const unread = items.some((n) => !n.read);
	async function open(n: Notice) {
		await markRead(n).catch(() => {});
		setItems((old) =>
			old.map((item) => (item.id === n.id ? { ...item, read: true } : item)),
		);
		const problem = destination(n, getJourney(n.journeyId), Date.now());
		if (problem) {
			setMessage(problem);
			openSheet("notifications");
			return;
		}
		closeSheet();
		await navigate(noticeLink(n));
	}
	const openFromPush = useEffectEvent(open);
	useEffect(() => {
		let alive = true;
		async function refresh() {
			const notices = await readInbox().catch(() => []);
			if (!alive) return;
			setItems(notices);
			const id = new URLSearchParams(location.hash.slice(1)).get("notice");
			if (id) {
				history.replaceState(
					history.state,
					"",
					location.pathname + location.search,
				);
				const notice = notices.find((n) => n.id === id);
				if (notice) void openFromPush(notice);
			}
		}
		void refresh();
		navigator.serviceWorker?.addEventListener("message", refresh);
		window.addEventListener("focus", refresh);
		return () => {
			alive = false;
			navigator.serviceWorker?.removeEventListener("message", refresh);
			window.removeEventListener("focus", refresh);
		};
	}, []);
	return (
		<div className="flex items-center gap-2">
			<button
				ref={bell}
				type="button"
				aria-haspopup="dialog"
				aria-label={unread ? "Notifications, unread alerts" : "Notifications"}
				onClick={() => {
					bell.current?.focus();
					setMessage("");
					openSheet("notifications");
				}}
				className="pressable ui-raised text-muted-foreground relative flex size-11 items-center justify-center rounded-full"
			>
				<BellIcon aria-hidden className="size-5" />
				{unread && (
					<span className="bg-brand absolute top-2 right-2 size-2.5 rounded-full ring-2 ring-white" />
				)}
			</button>
			<ProfileButton />
			{editing && (
				<dialog {...dialogProps} aria-labelledby="notifications-title">
					<div className="px-5 pt-4 pb-6">
						<div className="flex items-center justify-between">
							<h2 id="notifications-title" className="font-display text-2xl">
								Notifications
							</h2>
							<button
								type="button"
								className="flex size-11 items-center justify-center rounded-full"
								aria-label="Close notifications"
								onClick={closeSheet}
							>
								<XIcon aria-hidden className="size-5" />
							</button>
						</div>
						{message && (
							<p role="status" className="py-2 text-sm">
								{message}
							</p>
						)}
						{!items.length ? (
							<div className="grid justify-items-center gap-1 py-6">
								<MiraAvatar className="mb-2 size-14" />
								<p className="font-display text-xl">You’re all caught up</p>
								<p className="text-muted-foreground text-[15px]">
									Journey alerts will appear here.
								</p>
							</div>
						) : (
							<ul className="divide-border divide-y">
								{items.map((n) => {
									const Icon = n.down ? WarningCircleIcon : CheckCircleIcon;
									const diff = n.alternative?.minutes;
									return (
										<li key={n.id}>
											<button
												type="button"
												onClick={() => open(n)}
												className="flex w-full gap-3 py-4 text-left text-[15px]"
											>
												<Icon
													aria-hidden
													weight="fill"
													className={cn(
														"mt-0.5 size-5 shrink-0",
														n.down ? "text-danger" : "text-success",
													)}
												/>
												<span className="grid min-w-0 flex-1 gap-1 break-words">
													<span
														className={n.read ? "font-medium" : "font-bold"}
													>
														{n.down
															? "Elevator reported out of service"
															: "Elevator reported back in service"}
													</span>
													<span>
														{n.station} · Journey to {n.destination}
													</span>
													{diff !== undefined && (
														<span>
															{diff === 0
																? "Same travel time"
																: "Alternative takes " +
																	Math.abs(diff) +
																	" min " +
																	(diff > 0 ? "longer" : "less")}
														</span>
													)}
													<span className="text-caption text-muted-foreground">
														{ago(n.received)} · Reported{" "}
														{formatWhen(n.reportedAt)}
													</span>
												</span>
												{!n.read && (
													<span className="bg-brand mt-1.5 size-2 shrink-0 rounded-full">
														<span className="sr-only">Unread</span>
													</span>
												)}
											</button>
										</li>
									);
								})}
							</ul>
						)}
					</div>
				</dialog>
			)}
		</div>
	);
}
