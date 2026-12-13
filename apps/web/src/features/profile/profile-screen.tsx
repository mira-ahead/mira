import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@mira/ui/components/alert-dialog";
import {
	ArrowSquareOutIcon,
	CheckCircleIcon,
	QuestionIcon,
	WarningIcon,
	XCircleIcon,
} from "@phosphor-icons/react";
import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useRef, useState } from "react";
import { toast } from "sonner";

import { MiraAvatar } from "@/components/brand/mira-avatar";
import { Disclosure } from "@/components/disclosure";
import { ScreenHeader } from "@/components/shell/screen-header";
import { StepFreeNeed } from "@/components/shell/step-free-need";

import { useJourneys } from "../journeys/store";
import { clearSavedJourneys } from "./clear-saved-journeys";

const FORECAST_LEGEND = [
	{
		label: "Likely available",
		meaning: "Estimated at 80% or more for your time.",
		Icon: CheckCircleIcon,
		tone: "text-success",
	},
	{
		label: "Uncertain",
		meaning: "Estimated between 50% and 80%. Have a backup.",
		Icon: WarningIcon,
		tone: "text-warning",
	},
	{
		label: "Unavailable",
		meaning: "Reported out of service, or estimated below 50%.",
		Icon: XCircleIcon,
		tone: "text-danger",
	},
	{
		label: "No recent data",
		meaning:
			"Missing from recent status reports. Mira treats it as unverified, never as working.",
		Icon: QuestionIcon,
		tone: "text-unknown",
	},
] as const;

const SOURCES = [
	{
		name: "Île-de-France Mobilités",
		detail: "Routes and elevator status, copied three times a day",
		href: "https://data.iledefrance-mobilites.fr",
	},
	{
		name: "Dispotrains",
		detail: "Elevator history since 2013, used by the forecasts",
	},
	{
		name: "Timestral",
		detail: "Forecasting model, 24 hours ahead",
		href: "https://github.com/mistralai/timestral",
	},
	{
		name: "OpenFreeMap",
		detail: "Base map",
		href: "https://openfreemap.org",
	},
	{
		name: "OpenStreetMap contributors",
		detail: "Map data, ODbL",
		href: "https://www.openstreetmap.org/copyright",
	},
] as const;

function SectionTitle({ children }: { children: ReactNode }) {
	return (
		<h2 className="font-display px-5 pt-7 pb-3 text-[1.1875rem]">{children}</h2>
	);
}

export function ProfileScreen() {
	const journeys = useJourneys();
	const queryClient = useQueryClient();
	const storageHeading = useRef<HTMLHeadingElement>(null);
	const cleared = useRef(false);
	const [confirming, setConfirming] = useState(false);
	const count = journeys.length;

	return (
		<div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
			<ScreenHeader title="Profile" backTo="/journeys" />
			<div className="pb-10">
				<section
					aria-label="Mira on this device"
					className="ui-card rounded-panel mx-4 mt-1 flex items-center gap-4 p-4"
				>
					<MiraAvatar className="size-16" />
					<div className="min-w-0">
						<p className="font-display text-[1.375rem] leading-7">
							On this device
						</p>
						<p className="text-caption text-muted-foreground">
							Open your journey before leaving to check its elevators.
						</p>
					</div>
				</section>

				<SectionTitle>Your needs</SectionTitle>
				<div className="px-4">
					<StepFreeNeed />
					<p className="text-caption text-muted-foreground px-1 pt-2">
						Mira has no other settings yet. It only shows what it applies today.
					</p>
				</div>

				<SectionTitle>About Mira</SectionTitle>
				<div className="px-4">
					<Disclosure
						title="How forecasts work"
						summary="Estimates, not guarantees"
					>
						<div className="space-y-4 px-4">
							<p className="text-body">
								Mira estimates each elevator's availability for the moment you
								reach it, over the next 24 hours, from the latest status report
								and its history.
							</p>
							<dl className="space-y-3">
								{FORECAST_LEGEND.map(({ label, meaning, Icon, tone }) => (
									<div
										key={label}
										className="grid grid-cols-[1.5rem_1fr] gap-x-2"
									>
										<dt className="contents">
											<Icon
												aria-hidden
												weight="fill"
												className={`mt-0.5 size-5 ${tone}`}
											/>
											<span className={`text-body font-semibold ${tone}`}>
												{label}
											</span>
										</dt>
										<dd className="text-caption text-muted-foreground col-start-2">
											{meaning}
										</dd>
									</div>
								))}
							</dl>
						</div>
					</Disclosure>

					<Disclosure title="Privacy" summary="Saved journeys and alerts">
						<div className="space-y-3 px-4">
							<p className="text-body">
								Full journeys and notification history stay in this browser. If
								you enable alerts, Mira keeps your device subscription, station
								IDs, destination, route ID, times and required elevators until
								you turn alerts off or the journey ends. No account is needed.
							</p>
							<p className="text-body">
								To plan a journey, Mira sends the stations and the time to its
								server, which looks up routes and forecasts. Questions you ask
								in Ask Mira are sent to Mistral's model to get an answer. If you
								attach a journey, its stations, times, route and elevators are
								sent too. Mira traces those requests with Langfuse to monitor
								errors and speed.
							</p>
							<div>
								<p
									ref={storageHeading}
									tabIndex={-1}
									className="text-caption text-muted-foreground outline-none"
								>
									{count === 0
										? "No saved journeys on this device"
										: `${count} saved ${count === 1 ? "journey" : "journeys"} on this device`}
								</p>
								<AlertDialog open={confirming} onOpenChange={setConfirming}>
									<AlertDialogTrigger
										disabled={count === 0}
										className="pressable text-danger text-body min-h-11 font-semibold disabled:opacity-50"
									>
										Clear saved journeys
									</AlertDialogTrigger>
									<AlertDialogContent
										onBackdropClick={() => setConfirming(false)}
										finalFocus={() =>
											cleared.current ? storageHeading.current : true
										}
									>
										<AlertDialogHeader>
											<AlertDialogTitle>Clear saved journeys?</AlertDialogTitle>
											<AlertDialogDescription>
												This deletes {count} saved{" "}
												{count === 1 ? "journey" : "journeys"} from this device.
												It can't be undone, and Mira stops watching their
												elevators.
											</AlertDialogDescription>
										</AlertDialogHeader>
										<AlertDialogFooter>
											<AlertDialogCancel>Keep them</AlertDialogCancel>
											<AlertDialogAction
												variant="destructive"
												onClick={() => {
													clearSavedJourneys(queryClient);
													cleared.current = true;
													setConfirming(false);
													toast.success("Saved journeys cleared");
												}}
											>
												Clear
											</AlertDialogAction>
										</AlertDialogFooter>
									</AlertDialogContent>
								</AlertDialog>
							</div>
						</div>
					</Disclosure>

					<Disclosure
						title="Data sources and credits"
						summary={`${SOURCES.length} sources`}
					>
						<ul className="px-2">
							{SOURCES.map((source) => {
								const content = (
									<>
										<span className="min-w-0 flex-1">
											<span className="block font-medium">{source.name}</span>
											<span className="text-caption text-muted-foreground block">
												{source.detail}
											</span>
										</span>
										{"href" in source && (
											<>
												<ArrowSquareOutIcon
													aria-hidden
													className="text-muted-foreground size-4 shrink-0"
												/>
												<span className="sr-only">(opens in a new tab)</span>
											</>
										)}
									</>
								);
								const row =
									"flex min-h-14 items-center gap-3 rounded-xl px-3 py-2";
								return (
									<li key={source.name}>
										{"href" in source ? (
											<a
												href={source.href}
												target="_blank"
												rel="noreferrer"
												className={`pressable hover:bg-secondary ${row}`}
											>
												{content}
											</a>
										) : (
											<div className={row}>{content}</div>
										)}
									</li>
								);
							})}
						</ul>
					</Disclosure>
				</div>
			</div>
		</div>
	);
}
