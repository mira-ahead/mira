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
import { TrashIcon } from "@phosphor-icons/react";
import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useRef, useState } from "react";
import { toast } from "sonner";

import { ScreenHeader } from "@/components/shell/screen-header";

import { useJourneys } from "../journeys/store";
import { clearSavedJourneys } from "./clear-saved-journeys";

const SOURCES = [
	{
		name: "Routes",
		source: "Île-de-France Mobilités",
		detail:
			"Mira asks the IDFM journey planner for trips and drops any that use stairs.",
	},
	{
		name: "Elevator status",
		source: "IDFM open data, “état des ascenseurs”",
		detail:
			"Mira copies the public status of every elevator three times a day. A report can be hours old, and an elevator with no report is shown as unverified, never as working.",
	},
	{
		name: "Forecasts",
		source: "Timestral, from each elevator's past readings",
		detail:
			"The Timestral forecasting model estimates how likely each elevator is to work over the next 24 hours, from its history of status readings. It gives a probability, not a guarantee.",
	},
];

function Section({
	id,
	title,
	children,
}: {
	id: string;
	title: string;
	children: ReactNode;
}) {
	return (
		<section aria-labelledby={id} className="ui-card rounded-panel px-5 py-4">
			<h2 id={id} className="font-display text-heading">
				{title}
			</h2>
			<div className="mt-2 grid gap-3">{children}</div>
		</section>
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
			<div className="grid gap-3 px-4 pt-2 pb-8">
				<Section id="routing" title="Routing and preferences">
					<Body>
						<strong className="text-foreground">
							Step-free routing is always on.
						</strong>{" "}
						Mira only suggests routes without stairs, and you can't switch that
						off.
					</Body>
					<Body>
						There are no other settings yet. Mira shows only what it already
						applies.
					</Body>
				</Section>

				<Section id="privacy" title="Privacy and storage">
					<Body>
						Your saved journeys, and the alerts you chose to keep a plan for,
						are stored only in this browser, on this device. Mira has no account
						and no sync: they don't follow you to another phone or browser, and
						Mira's servers don't keep a copy.
					</Body>
					<Body>
						To plan a journey, Mira sends the stations and the time to its
						server, which looks up routes and forecasts. Questions you ask in
						Ask Mira are sent to Mistral's model to get an answer, and Mira
						traces those requests with Langfuse to monitor errors and speed.
					</Body>
					<Body>
						Clearing your browser data, or the button below, deletes your saved
						journeys for good.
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
								render={<Button variant="destructive" disabled={count === 0} />}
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
										{count === 1 ? "journey" : "journeys"} from this device. It
										can't be undone, and Mira stops watching their elevators.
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
				</Section>

				<Section id="sources" title="Where the data comes from">
					<dl className="grid gap-4">
						{SOURCES.map(({ name, source, detail }) => (
							<div key={name}>
								<dt className="text-body font-semibold">
									{name}
									<span className="text-muted-foreground font-normal">
										{" "}
										from {source}
									</span>
								</dt>
								<dd className="text-body text-muted-foreground mt-1 max-w-prose">
									{detail}
								</dd>
							</div>
						))}
					</dl>
				</Section>
			</div>
		</div>
	);
}
