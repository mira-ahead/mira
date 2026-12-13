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
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ProfileButton } from "@/components/shell/profile-button";
import { SkyHero } from "@/components/shell/sky-hero";
import { StationLookup } from "@/features/explore/station-lookup";
import { PlaceSearch } from "@/features/plan/components/place-search";
import { WhenControls } from "@/features/plan/components/when-controls";
import { parisNow, planDate } from "@/features/plan/paris-time";
import {
	type JourneyPlan,
	routeSearch,
	type Schedule,
} from "@/features/plan/route-search";

import { greeting } from "./greeting";

declare module "@tanstack/react-router" {
	interface HistoryState {
		journeyPlan?: JourneyPlan;
	}
}

type Field = "from" | "to" | "when" | "station";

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
	const [sheet, setSheet] = useState<{ field: Field; key: number } | null>(
		null,
	);
	const sheetKey = useRef(0);
	const editing = sheet?.field;
	const openSheet = (field: Field) =>
		setSheet({ field, key: ++sheetKey.current });
	const [draft, setDraft] = useState<Schedule>(plan);
	const dialog = useRef<HTMLDialogElement>(null);
	const closeSheet = () => {
		const node = dialog.current;
		if (!node?.open) return;
		// Restore focus immediately. Keep the closing sheet painted until its CSS transitions finish.
		node.close();
		const transitions = node.getAnimations();
		const release = () =>
			setSheet((current) => (current === sheet ? null : current));
		if (!transitions.length) return release();
		void Promise.allSettled(
			transitions.map((animation) => animation.finished),
		).then(release);
	};
	useLayoutEffect(() => {
		if (sheet) dialog.current?.showModal();
	}, [sheet]);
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
		<div className="flex min-h-0 flex-1 flex-col overflow-y-auto [&>*]:shrink-0">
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
			<div className="my-auto pt-4 pb-3">
				<button
					type="button"
					aria-haspopup="dialog"
					onClick={(event) => {
						event.currentTarget.focus();
						openSheet("station");
					}}
					className="group rounded-panel mx-4 flex w-[calc(100%-2rem)] flex-col overflow-hidden bg-[linear-gradient(180deg,#ffead6,#ffce9d)] text-left text-[#442635] [@media(max-height:700px)]:flex-row [@media(max-height:700px)]:items-center"
				>
					<span className="flex items-center justify-between gap-2 px-4 pt-4 [@media(max-height:700px)]:py-3 [@media(max-height:700px)]:pr-1">
						<span>
							<span className="font-display block text-lg leading-tight">
								Check station elevators
							</span>
							<span className="text-caption mt-1 block">
								Look up a station’s elevator status
							</span>
						</span>
						<span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/80 group-hover:bg-white [@media(max-height:700px)]:hidden">
							<ArrowRightIcon aria-hidden className="size-5" />
						</span>
					</span>
					<img
						src="/paris-metro.svg"
						alt=""
						className="block w-full [@media(max-height:700px)]:h-24 [@media(max-height:700px)]:w-1/3 [@media(max-height:700px)]:mask-l-from-80% [@media(max-height:700px)]:object-cover [@media(max-height:700px)]:object-left"
						width="360"
						height="144"
					/>
				</button>
			</div>
			{editing && (
				<dialog
					key={sheet.key}
					ref={dialog}
					aria-label={
						{
							when: "When",
							from: "From",
							to: "To",
							station: "Check station elevators",
						}[editing]
					}
					className="journey-sheet bg-background mx-auto mt-auto max-h-[85dvh] w-full max-w-[428px] overflow-y-auto rounded-t-3xl pb-[env(safe-area-inset-bottom)] backdrop:bg-black/40 max-md:max-w-full"
					onCancel={(event) => {
						event.preventDefault();
						closeSheet();
					}}
				>
					{editing === "station" ? (
						<StationLookup onClose={closeSheet} />
					) : editing === "when" ? (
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
									if (!dialog.current?.open || sheet.key !== sheetKey.current)
										return;
									setPlan({ ...plan, [editing]: { id, name } });
									closeSheet();
								}}
								onClose={closeSheet}
							/>
						</div>
					)}
				</dialog>
			)}
		</div>
	);
}
