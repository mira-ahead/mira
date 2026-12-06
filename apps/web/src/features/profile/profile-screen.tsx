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
import { Button } from "@mira/ui/components/button";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@mira/ui/components/collapsible";
import {
	CaretDownIcon,
	CheckCircleIcon,
	TrashIcon,
} from "@phosphor-icons/react";
import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useRef, useState } from "react";
import { toast } from "sonner";

import { ScreenHeader } from "@/components/shell/screen-header";

import { useJourneys } from "../journeys/store";
import { clearSavedJourneys } from "./clear-saved-journeys";

const FORECAST_LABELS = [
	["Likely available", "Estimated at 80% or more for your time."],
	["Uncertain", "Estimated between 50% and 80%. Have a backup."],
	["Unavailable", "Estimated below 50%."],
] as const;

const SOURCES = [
	{
		name: "Île-de-France Mobilités",
		use: "Routes, and the public elevator status reports Mira copies three times a day",
		href: "https://data.iledefrance-mobilites.fr/explore/dataset/etat-des-ascenseurs/",
	},
	{
		name: "Dispotrains",
		use: "Elevator history from 2013, the past readings the forecasts learn from",
	},
	{
		name: "Timestral",
		use: "The forecasting model that estimates each elevator over the next 24 hours",
	},
];

function Heading({ children }: { children: ReactNode }) {
	return (
		<h2 className="font-display text-heading mt-4 mb-3 px-1">{children}</h2>
	);
}

function AboutRow({
	title,
	subtitle,
	children,
}: {
	title: string;
	subtitle: string;
	children: ReactNode;
}) {
	return (
		<Collapsible className="ui-card rounded-panel">
			<CollapsibleTrigger className="group pressable flex min-h-16 w-full items-center gap-3 rounded-[inherit] px-5 py-3 text-left">
				<span className="min-w-0 flex-1">
					<span className="text-body block font-semibold">{title}</span>
					<span className="text-caption text-muted-foreground block">
						{subtitle}
					</span>
				</span>
				<CaretDownIcon
					aria-hidden
					className="text-muted-foreground size-5 shrink-0 transition-transform duration-200 group-data-[panel-open]:rotate-180"
				/>
			</CollapsibleTrigger>
			<CollapsibleContent className="grid gap-3 px-5 pb-4">
				{children}
			</CollapsibleContent>
		</Collapsible>
	);
}

function Body({ children }: { children: ReactNode }) {
	return (
		<p className="text-body text-muted-foreground max-w-prose">{children}</p>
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
			<div className="px-4 pb-8">
				<Heading>Your needs</Heading>
				<section
					aria-label="Your needs"
					className="ui-card rounded-panel flex items-center gap-3 px-5 py-4"
				>
					<div className="min-w-0 flex-1">
						<h3 className="text-body font-semibold">Step-free access</h3>
						<p className="text-caption text-muted-foreground">
							Required: routes with stairs are never offered.
						</p>
					</div>
					<span className="bg-success-surface text-success text-caption flex shrink-0 items-center gap-1 rounded-full px-3 py-1 font-semibold">
						<CheckCircleIcon aria-hidden weight="fill" className="size-4" />
						Always on
					</span>
				</section>
				<p className="text-caption text-muted-foreground mt-2 px-1">
					Mira has no other settings yet. It only shows what it applies today.
				</p>

				<Heading>About Mira</Heading>
				<div className="grid gap-2">
					<AboutRow
						title="How forecasts work"
						subtitle="Estimates, not guarantees"
					>
						<Body>
							Mira estimates how likely each elevator is to work over the next
							24 hours, from its latest status report and its history.
						</Body>
						<dl className="grid gap-2">
							{FORECAST_LABELS.map(([label, detail]) => (
								<div key={label}>
									<dt className="text-body font-semibold">{label}</dt>
									<dd className="text-caption text-muted-foreground">
										{detail}
									</dd>
								</div>
							))}
							<div>
								<dt className="text-body font-semibold">No recent data</dt>
								<dd className="text-caption text-muted-foreground">
									Missing from recent status reports. Mira treats it as
									unverified, never as working.
								</dd>
							</div>
						</dl>
					</AboutRow>

					<AboutRow
						title="Privacy"
						subtitle="Saved journeys stay on this device"
					>
						<Body>
							Your saved journeys, and the alerts you chose to keep a plan for,
							are stored only in this browser. Mira has no account and no sync:
							they don't follow you to another phone or browser, and Mira's
							servers don't keep a copy.
						</Body>
						<Body>
							To plan a journey, Mira sends the stations and the time to its
							server, which looks up routes and forecasts. Questions you ask in
							Ask Mira are sent to Mistral's model to get an answer, and Mira
							traces those requests with Langfuse to monitor errors and speed.
						</Body>
						<div>
							<h3
								ref={storageHeading}
								tabIndex={-1}
								className="text-caption mb-2 font-semibold outline-none"
							>
								{count === 0
									? "No saved journeys on this device"
									: `${count} saved ${count === 1 ? "journey" : "journeys"} on this device`}
							</h3>
							<AlertDialog open={confirming} onOpenChange={setConfirming}>
								<AlertDialogTrigger
									render={
										<Button variant="destructive" disabled={count === 0} />
									}
								>
									<TrashIcon aria-hidden className="mr-1.5 size-5" />
									Clear saved journeys
								</AlertDialogTrigger>
								<AlertDialogContent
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
					</AboutRow>

					<AboutRow title="Data sources" subtitle={`${SOURCES.length} sources`}>
						<ul className="grid gap-3">
							{SOURCES.map(({ name, use, href }) => (
								<li key={name}>
									<p className="text-body font-semibold">
										{href ? (
											<a
												href={href}
												target="_blank"
												rel="noreferrer"
												className="text-brand underline"
											>
												{name}
												<span className="sr-only"> (opens in a new tab)</span>
											</a>
										) : (
											name
										)}
									</p>
									<p className="text-caption text-muted-foreground">{use}</p>
								</li>
							))}
						</ul>
					</AboutRow>
				</div>
			</div>
		</div>
	);
}
