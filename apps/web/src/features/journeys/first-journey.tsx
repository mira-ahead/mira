import "./first-journey.css";
import { Button } from "@mira/ui/components/button";
import {
	ArrowRightIcon,
	CaretDownIcon,
	ClockIcon,
	MapPinIcon,
	RecordIcon,
} from "@phosphor-icons/react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ProfileButton } from "@/components/shell/profile-button";
import { SkyHero } from "@/components/shell/sky-hero";
import { PlaceSearch } from "@/features/plan/components/place-search";
import { WhenControls } from "@/features/plan/components/when-controls";
import { parisNow, planDate } from "@/features/plan/paris-time";
import {
	type JourneyPlan,
	routeSearch,
	type Schedule,
} from "@/features/plan/route-search";
import { greeting } from "./greeting";
import { useJourneySheet } from "./use-journey-sheet";

declare module "@tanstack/react-router" {
	interface HistoryState {
		journeyPlan?: JourneyPlan;
	}
}

type Field = "from" | "to" | "when";

export function FirstJourney() {
	const navigate = useNavigate();
	const saved = useLocation({
		select: (location) => location.state.journeyPlan,
	});
	const [plan, setPlan] = useState<JourneyPlan>(
		() =>
			saved ?? {
				from: null,
				to: null,
				mode: "departAt",
				date: parisNow().date,
				time: null,
			},
	);
	const [draft, setDraft] = useState<Schedule>(plan);
	const { editing, openSheet, closeSheet, isOpen, dialogProps, key } =
		useJourneySheet<Field>();
	const [now, setNow] = useState(parisNow);
	useEffect(() => {
		const timer = setInterval(() => setNow(parisNow()), 30000);
		return () => clearInterval(timer);
	}, []);
	const date = planDate(plan.date, now.date);
	const when =
		date === now.date && plan.time === null && plan.mode === "departAt"
			? "Today · Depart now"
			: `${date === now.date ? "Today" : "Tomorrow"} · ${plan.mode === "departAt" ? "Depart at" : "Arrive by"} ${plan.time ?? now.time}`;
	const { search, reason } = routeSearch({ ...plan, date });
	const findRoutes = async () => {
		const current = { ...plan, date: planDate(plan.date, parisNow().date) };
		const { search } = routeSearch(current);
		if (!search) return setNow(parisNow());
		// Store the draft on this history entry only, including for browser Back.
		await navigate({
			to: "/journeys",
			replace: true,
			state: (prev) => ({ ...prev, journeyPlan: current }),
			resetScroll: false,
		});
		await navigate({ to: "/routes", search });
	};

	return (
		<>
			<SkyHero
				title={greeting(new Date())}
				status={
					search
						? "Ready to find step-free routes."
						: reason
							? "Check your journey details."
							: plan.to
								? "Where are you starting from?"
								: plan.from
									? "Choose your destination."
									: "Where are you heading?"
				}
				trailing={<ProfileButton />}
				className="min-h-[236px] pb-10"
			/>
			<div className="relative -mt-3 px-4">
				<section
					aria-label="Plan a journey"
					className="ui-raised rounded-panel space-y-3 p-4"
				>
					<div className="divide-border/70 divide-y">
						{(
							[
								[
									"from",
									"From",
									plan.from?.name ?? "Choose a starting point",
									RecordIcon,
								],
								[
									"to",
									"To",
									plan.to?.name ?? "Choose a destination",
									MapPinIcon,
								],
								["when", "When", when, ClockIcon],
							] as const
						).map(([field, label, value, Icon]) => (
							<button
								key={field}
								type="button"
								aria-haspopup="dialog"
								data-active={editing === field}
								className="journey-field hover:bg-surface flex min-h-16 w-full items-center gap-2 px-1 py-3 text-left"
								onClick={(event) => {
									event.currentTarget.focus();
									openSheet(field);
									if (field === "when")
										setDraft({ date, time: plan.time, mode: plan.mode });
								}}
							>
								<Icon aria-hidden className="text-brand size-5 shrink-0" />
								<span className="min-w-0 flex-1">
									<span className="text-caption text-muted-foreground block">
										{label}
									</span>
									<span className="block text-[0.9375rem] font-semibold break-words">
										{value}
									</span>
								</span>
								<CaretDownIcon
									aria-hidden
									className="journey-caret text-muted-foreground size-4 shrink-0"
								/>
							</button>
						))}
					</div>
					{reason && (
						<p role="status" className="text-caption text-danger px-2">
							{reason}
						</p>
					)}
					<Button
						size="lg"
						className="w-full"
						disabled={!search}
						onClick={findRoutes}
					>
						Find routes <ArrowRightIcon aria-hidden />
					</Button>
				</section>
			</div>
			{editing && (
				<dialog
					key={key}
					{...dialogProps}
					aria-label={{ when: "When", from: "From", to: "To" }[editing]}
				>
					{editing === "when" ? (
						<div className="space-y-4 py-4">
							<div className="flex items-center justify-between px-4">
								<h2 className="font-display text-xl">When</h2>
								<Button variant="ghost" size="sm" onClick={closeSheet}>
									Cancel
								</Button>
							</div>
							<WhenControls
								{...draft}
								today={now.date}
								time={draft.time ?? now.time}
								setDate={(date) => setDraft({ ...draft, date })}
								setTime={(time) => setDraft({ ...draft, time })}
								setMode={(mode) => setDraft({ ...draft, mode })}
							/>
							<div className="px-4">
								<Button
									className="w-full"
									disabled={draft.time === ""}
									onClick={() => {
										const live =
											draft.date === now.date &&
											draft.mode === "departAt" &&
											draft.time === null;
										setPlan({
											...plan,
											...draft,
											time: live ? null : (draft.time ?? parisNow().time),
										});
										closeSheet();
									}}
								>
									Done
								</Button>
							</div>
						</div>
					) : (
						<div className="h-[65dvh]">
							<PlaceSearch
								field={editing}
								onPick={({ id, name }) => {
									if (!isOpen()) return;
									setPlan({ ...plan, [editing]: { id, name } });
									closeSheet();
								}}
								onClose={closeSheet}
							/>
						</div>
					)}
				</dialog>
			)}
		</>
	);
}
