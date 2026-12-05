import { Badge } from "@mira/ui/components/badge";
import { Button } from "@mira/ui/components/button";
import { Input } from "@mira/ui/components/input";
import { Skeleton } from "@mira/ui/components/skeleton";
import { cn } from "@mira/ui/lib/utils";
import {
	CheckCircleIcon,
	QuestionIcon,
	WarningIcon,
	XCircleIcon,
} from "@phosphor-icons/react";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { ScreenHeader } from "@/components/shell/screen-header";
import {
	getJourneyRisk,
	type JourneyRisk,
	JourneyRiskError,
} from "./api/get-journey-risk";
import {
	earliestChoice,
	latestChoice,
	toInputValue,
	tomorrowAtNine,
} from "./journey-time";
import { JOURNEYS, type Journey } from "./journeys";

const LABELS = {
	likely_available: {
		text: "Likely accessible",
		variant: "success",
		Icon: CheckCircleIcon,
	},
	uncertain: { text: "Uncertain", variant: "warning", Icon: WarningIcon },
	unavailable: { text: "Likely blocked", variant: "danger", Icon: XCircleIcon },
	unverified: { text: "Not verified", variant: "unknown", Icon: QuestionIcon },
} as const;

const percent = (value: number) => `${Math.round(value * 100)}%`;

const errorMessage = (error: unknown): string => {
	if (error instanceof JourneyRiskError) {
		if (error.code === "at_out_of_range") {
			return "Pick a time between the next full hour and 48 hours from now.";
		}
		if (error.code === "forecast_unavailable") {
			return "Timestral is not answering right now. Try again in a moment.";
		}
	}
	return "Something went wrong. Try again.";
};

export function JourneyRiskScreen() {
	const [now] = useState(() => new Date());
	const [journey, setJourney] = useState<Journey>(JOURNEYS[0] as Journey);
	const [when, setWhen] = useState(() => toInputValue(tomorrowAtNine(now)));
	const mutation = useMutation({
		mutationFn: ({ elevatorIds, at }: { elevatorIds: string[]; at: string }) =>
			getJourneyRisk(elevatorIds, at),
	});

	const at = new Date(when);
	const canSubmit = !Number.isNaN(at.getTime()) && !mutation.isPending;

	const analyse = () => {
		if (!canSubmit) return;
		mutation.mutate({
			elevatorIds: journey.elevators.map((elevator) => elevator.id),
			at: at.toISOString(),
		});
	};

	return (
		<div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
			<ScreenHeader title="Journey risk" backTo="/journeys" />
			<div className="grid gap-5 px-5 pt-4 pb-8">
				<section className="grid gap-2">
					<h2 className="font-display text-heading">Will it still work?</h2>
					<p className="text-body text-muted-foreground max-w-prose">
						Pick a trip and a time in the next 24 hours. Mira reads how likely
						each elevator is to work then, from the forecast made after the
						latest elevator report.
					</p>
				</section>

				<section className="grid gap-2" aria-label="Journeys">
					<div className="grid gap-2">
						{JOURNEYS.map((option) => {
							const selected = option.id === journey.id;
							return (
								<button
									key={option.id}
									type="button"
									aria-pressed={selected}
									onClick={() => {
										setJourney(option);
										mutation.reset();
									}}
									className={cn(
										"ui-raised rounded-panel flex items-center justify-between gap-3 px-4 py-3 text-left outline-none",
										"focus-visible:ring-ring/50 focus-visible:ring-[3px]",
										selected && "ring-ring ring-2",
									)}
								>
									<span className="font-semibold">
										{option.from} → {option.to}
									</span>
									<span className="text-caption text-muted-foreground shrink-0">
										{option.elevators.length} elevators
									</span>
								</button>
							);
						})}
					</div>
				</section>

				<section className="grid gap-2">
					<label htmlFor="journey-time" className="text-caption font-semibold">
						When do you travel?
					</label>
					<Input
						id="journey-time"
						type="datetime-local"
						value={when}
						min={toInputValue(earliestChoice(now))}
						max={toInputValue(latestChoice(now))}
						onChange={(event) => {
							setWhen(event.target.value);
							mutation.reset();
						}}
					/>
				</section>

				<Button type="button" onClick={analyse} disabled={!canSubmit}>
					{mutation.isPending
						? "Timestral is computing…"
						: "Check with Timestral"}
				</Button>

				{mutation.isPending && (
					<div className="grid gap-2" aria-live="polite">
						<Skeleton className="h-28" />
						<Skeleton className="h-14" />
						<Skeleton className="h-14" />
						<p className="text-caption text-muted-foreground">
							The first call can take up to 15 seconds while the model wakes up.
						</p>
					</div>
				)}

				{mutation.isError && (
					<p role="alert" className="text-body text-danger">
						{errorMessage(mutation.error)}
					</p>
				)}

				{mutation.isSuccess && (
					<RiskResult risk={mutation.data} journey={journey} />
				)}
			</div>
		</div>
	);
}

function RiskResult({
	risk,
	journey,
}: {
	risk: JourneyRisk;
	journey: Journey;
}) {
	const label = LABELS[risk.label];
	const names = new Map(
		journey.elevators.map((elevator) => [elevator.id, elevator.name]),
	);
	const nameOf = (id: string) => names.get(id) ?? id;
	const when = new Date(risk.at).toLocaleString(undefined, {
		weekday: "short",
		hour: "2-digit",
		minute: "2-digit",
	});

	return (
		<section className="grid gap-3" aria-live="polite">
			<div className="ui-raised rounded-panel grid gap-2 px-5 py-5">
				<div className="flex items-center justify-between gap-3">
					<p className="text-caption text-muted-foreground">
						{journey.from} → {journey.to}, {when}
					</p>
					<Badge variant={label.variant} icon={<label.Icon aria-hidden />}>
						{label.text}
					</Badge>
				</div>
				{risk.journey ? (
					<>
						<p className="font-display text-display">
							{percent(risk.journey.median)}
						</p>
						<p className="text-caption text-muted-foreground">
							Likely range {percent(risk.journey.low)} to{" "}
							{percent(risk.journey.high)} that every elevator works.
						</p>
					</>
				) : (
					<p className="text-body text-muted-foreground">
						No recent reading for these elevators, so Mira cannot say.
					</p>
				)}
			</div>

			<ul className="grid gap-2">
				{risk.elevators.map((elevator) => {
					const status = LABELS[elevator.label];
					return (
						<li
							key={elevator.id}
							className="ui-raised rounded-panel flex items-center justify-between gap-3 px-4 py-3"
						>
							<span className="text-body min-w-0">{nameOf(elevator.id)}</span>
							<span className="flex shrink-0 items-center gap-2">
								<span className="font-semibold">
									{percent(elevator.median)}
								</span>
								<Badge
									variant={status.variant}
									icon={<status.Icon aria-hidden />}
								>
									{status.text}
								</Badge>
							</span>
						</li>
					);
				})}
				{risk.unverified.map((id) => (
					<li
						key={id}
						className="ui-raised rounded-panel flex items-center justify-between gap-3 px-4 py-3"
					>
						<span className="text-body min-w-0">{nameOf(id)}</span>
						<Badge variant="unknown" icon={<QuestionIcon aria-hidden />}>
							No recent reading
						</Badge>
					</li>
				))}
			</ul>

			<p className="text-caption text-muted-foreground">
				Forecast by Timestral {risk.hoursAhead} hours ahead, after the latest
				elevator report. This is a risk level, not a guarantee: the model is
				Timestral-5M, used as is.
			</p>
		</section>
	);
}
