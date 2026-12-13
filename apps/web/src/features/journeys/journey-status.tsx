import { Button, buttonVariants } from "@mira/ui/components/button";
import { cn } from "@mira/ui/lib/utils";
import { ArrowsClockwiseIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { MiraAvatar } from "@/components/brand/mira-avatar";
import { formatTime } from "../forecast/format";
import { isWeak, routeName } from "./alert-rule";
import { arrivalWarning, statusMessage } from "./status-message";
import type { SavedJourney } from "./store";
import { pendingAlert, type useJourneyWatch } from "./watch";
import { AlternativesFailure, MonitoringLimits } from "./watch-status";

export function JourneyStatus({
	journey,
	compact = false,
	query,
}: {
	journey: SavedJourney;
	compact?: boolean;
	query: ReturnType<typeof useJourneyWatch>;
}) {
	const { data, isError, isFetching, refetch } = query;
	const watch = data?.watch;
	const pending = watch?.risk ? pendingAlert(journey.id, watch.checks) : null;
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
	const compare = better && (!compact || !kept);
	return (
		<section
			aria-label="Journey check"
			className={cn(
				"space-y-3",
				!compact && "ui-raised rounded-panel mx-4 mt-4 p-4",
			)}
		>
			<div aria-live="polite" className="flex items-start gap-2">
				{watch?.risk ? (
					<WarningCircleIcon
						aria-hidden
						weight="fill"
						className="text-danger mt-0.5 size-6 shrink-0"
					/>
				) : (
					!compact && <MiraAvatar className="size-8 shrink-0" />
				)}
				<div>
					{pending?.reopened && (
						<p className="text-danger font-semibold">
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
							compact ? "text-[15px]" : "text-[1.125rem] leading-6",
						)}
					>
						{message}
					</p>
					{watch && !isError && !searchFailed && (
						<p className="text-caption text-muted-foreground mt-1">
							{better
								? `${routeName(better.route)} · Leave ${formatTime(better.route.departAt)} · Arrive ${formatTime(better.route.arriveAt)}`
								: "No verified alternative found."}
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
				<p className="text-danger text-[15px] font-semibold">{warning}</p>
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
						className: "w-full",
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
						<div className="border-border/70 flex flex-wrap items-center justify-between gap-x-1 border-t pt-1">
							{!searchFailed && data?.checks.length !== 0 && (
								<Button
									variant="ghost"
									className="px-2"
									disabled={isFetching}
									onClick={() => void refetch()}
								>
									<ArrowsClockwiseIcon aria-hidden />
									{isFetching ? "Checking…" : "Check again"}
								</Button>
							)}
							<Link
								to="/ask"
								search={{ journey: journey.id }}
								className={buttonVariants({
									variant: "ghost",
									className: "px-2",
								})}
							>
								<MiraAvatar className="size-6" />
								Ask Mira
							</Link>
						</div>
					)}
					{!free && (
						<MonitoringLimits
							className="text-caption text-muted-foreground"
							checkedAt={data?.checkedAt}
						/>
					)}
				</>
			)}
		</section>
	);
}
