import { Button, buttonVariants } from "@mira/ui/components/button";
import { cn } from "@mira/ui/lib/utils";
import { ArrowsClockwiseIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { MiraAvatar } from "@/components/brand/mira-avatar";
import { formatTime } from "../forecast/format";
import { isWeak, routeName } from "./alert-rule";
import { checkedAtLabel } from "./checked-at";
import { checkEvidence } from "./comparison";
import { arrivalWarning, statusMessage } from "./status-message";
import type { SavedJourney } from "./store";
import type { useJourneyWatch } from "./watch";
import { AlternativesFailure } from "./watch-status";

export function JourneyStatus({
	journey,
	compact = false,
	nextJourney = false,
	query,
}: {
	journey: SavedJourney;
	compact?: boolean;
	nextJourney?: boolean;
	query: ReturnType<typeof useJourneyWatch>;
}) {
	const { data, isError, isFetching, refetch, pending } = query;
	const watch = data?.watch;

	const risk = pending?.risk;
	const evidence = risk && watch && checkEvidence(risk, watch.checkedAt);
	const dusk =
		(nextJourney || !compact) &&
		!isError &&
		risk &&
		(risk.elevator?.state === "out_of_service"
			? evidence?.report === "fresh"
			: risk.label === "unavailable" && evidence?.forecast === "fresh");
	const alertTone = dusk ? "text-dusk-accent" : "text-danger";
	const kept = watch?.risk && !pending;
	const better = !isError && watch?.better;
	const searchFailed = watch?.alternativesFailed && !isError;
	const warning =
		better && arrivalWarning(better.route.arriveAt, journey.arriveBy);
	const free = data?.verification === "elevator-free";
	const message = isError
		? "Check failed. Try again before leaving."
		: data === undefined
			? "Checking elevators…"
			: data === null
				? "This journey is over."
				: statusMessage(data, pending?.risk);
	const incomplete =
		data &&
		(data.verification === "unverified" ||
			data.checks.some((c) => isWeak(c, new Date(data.checkedAt))));
	const secondaryAction = dusk
		? "max-[359px]:px-1 max-[359px]:text-[14px] px-2"
		: "px-2";
	const compare = better && (!compact || !kept);
	return (
		<section
			aria-label="Journey check"
			className={cn(
				"space-y-3",
				nextJourney && "mt-4",
				nextJourney && !dusk && "border-border/70 border-t pt-3",
				!compact && "ui-raised rounded-panel mx-4 mt-4 p-4",
			)}
		>
			<div
				className={cn(
					"space-y-3",
					dusk &&
						"ui-dusk [&_.btn-ghost]:text-dusk-ink rounded-[18px] p-3.5 [overflow-wrap:anywhere] shadow-none [&_.btn-ghost:hover]:bg-white/10",
					dusk && (compact ? "-mx-2 -mb-1" : "-mx-1 -mt-1"),
				)}
			>
				<div aria-live="polite" className="flex items-start gap-2">
					{watch?.risk ? (
						<WarningCircleIcon
							aria-hidden
							weight="fill"
							className={cn("mt-0.5 size-6 shrink-0", alertTone)}
						/>
					) : (
						!compact && <MiraAvatar className="size-8 shrink-0" />
					)}
					<div>
						{pending?.reopened && (
							<p className={cn("font-semibold", alertTone)}>
								Risk increased since you chose to stay.
							</p>
						)}
						{kept && (
							<p className="text-caption text-muted-foreground">
								You kept this route
							</p>
						)}
						<p
							className={cn(
								"font-semibold",
								dusk
									? "text-base leading-[1.35] text-pretty"
									: compact
										? "text-[15px]"
										: "text-[1.125rem] leading-6",
							)}
						>
							{dusk ? message.replace(/ (AM|PM)\b/g, "\u00a0$1") : message}
						</p>
						{watch && !isError && !searchFailed && (
							<p
								className={
									dusk
										? "text-dusk-muted mt-2 -ml-8 text-[14px] leading-5"
										: "text-caption text-muted-foreground mt-1"
								}
							>
								{!better ? (
									"No verified alternative found."
								) : dusk ? (
									<>
										{routeName(better.route)} ·{" "}
										<span className="inline-block">
											{formatTime(better.route.departAt)} →{" "}
											{formatTime(better.route.arriveAt)}
										</span>
									</>
								) : (
									`${routeName(better.route)} · Leave ${formatTime(better.route.departAt)} · Arrive ${formatTime(better.route.arriveAt)}`
								)}
							</p>
						)}
					</div>
				</div>
				{searchFailed && (
					<AlternativesFailure
						retrying={isFetching}
						onRetry={() => void refetch()}
					/>
				)}
				{warning && (
					<p className={cn("text-[15px] font-semibold", alertTone)}>
						{warning}
					</p>
				)}
				{compare && (
					<Link
						to="/journeys/$journeyId/recommendation"
						params={{ journeyId: journey.id }}
						search={{
							alternative: better.route.id,
							departAt: better.route.departAt,
						}}
						className={buttonVariants({
							variant: kept ? "outline" : "default",
							className: cn(
								"w-full",
								dusk &&
									"focus-visible:outline-dusk-accent! text-[19px] font-bold! hover:brightness-100 focus-visible:outline-2! focus-visible:outline-offset-2 focus-visible:outline-solid!",
							),
						})}
					>
						Compare routes
					</Link>
				)}
				{compact && watch?.risk && !better && !kept && !searchFailed && (
					<Link
						to="/journeys/$journeyId"
						params={{ journeyId: journey.id }}
						className={buttonVariants({
							variant: "outline",
							className: "w-full",
						})}
					>
						Review journey
					</Link>
				)}
			</div>
			{!compact && data !== null && (
				<>
					{incomplete && !watch && (
						<Button
							className="w-full"
							variant="outline"
							onClick={query.searchAlternatives}
						>
							Find a verified route
						</Button>
					)}
					{watch && !better && !searchFailed && (
						<Link
							to="/plan"
							search={{
								from: journey.from.id,
								fromName: journey.from.name,
								to: journey.to.id,
								toName: journey.to.name,
							}}
							className={buttonVariants({ className: "w-full" })}
						>
							Try another time
						</Link>
					)}
					{!free && (
						<div
							className={cn(
								"flex flex-wrap items-center justify-between gap-x-1",
								!dusk && "border-border/70 border-t pt-1",
							)}
						>
							<div className="flex flex-wrap items-center gap-x-1">
								{!searchFailed && data?.checks.length !== 0 && (
									<Button
										variant="ghost"
										className={secondaryAction}
										disabled={isFetching}
										onClick={() => void refetch()}
									>
										<ArrowsClockwiseIcon aria-hidden />
										{isFetching ? "Checking…" : "Check again"}
									</Button>
								)}
								{data && (
									<span className="text-caption text-muted-foreground">
										{checkedAtLabel(data.checkedAt, isError)}
									</span>
								)}
							</div>
							<Link
								to="/ask"
								search={{ journey: journey.id }}
								className={buttonVariants({
									variant: "ghost",
									className: secondaryAction,
								})}
							>
								<MiraAvatar className="size-6" />
								Ask Mira
							</Link>
						</div>
					)}
					{!free && (
						<p className="text-caption text-muted-foreground">
							Reopen Mira before you leave. No background alerts.
						</p>
					)}
				</>
			)}
		</section>
	);
}
