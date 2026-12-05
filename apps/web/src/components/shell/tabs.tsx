import { cn } from "@mira/ui/lib/utils";
import {
	CalendarBlankIcon,
	type Icon,
	MapTrifoldIcon,
} from "@phosphor-icons/react";
import { Link, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { MiraAvatar } from "@/components/brand/mira-avatar";

type TabIcon = (state: { active: boolean; className: string }) => ReactNode;

type Tab = {
	to: "/explore" | "/ask" | "/journeys";
	label: string;
	icon: TabIcon;
};

const glyph =
	(Glyph: Icon): TabIcon =>
	({ active, className }) => (
		<Glyph
			aria-hidden
			weight={active ? "bold" : "regular"}
			className={cn(className, active && "text-primary")}
		/>
	);

const TABS: readonly Tab[] = [
	{ to: "/journeys", label: "Journeys", icon: glyph(CalendarBlankIcon) },
	{ to: "/explore", label: "Explore", icon: glyph(MapTrifoldIcon) },
	{
		to: "/ask",
		label: "Ask Mira",
		icon: ({ active, className }) => (
			<MiraAvatar
				className={cn(
					className,
					"border-0",
					active && "ring-primary ring-surface ring-2 ring-offset-1",
				)}
			/>
		),
	},
];

export function TabBar({ className }: { className?: string }) {
	const pathname = useRouterState({
		select: (state) => state.location.pathname,
	});
	const activeIndex = Math.max(
		0,
		TABS.findIndex((tab) => pathname.startsWith(tab.to)),
	);

	return (
		<nav
			aria-label="Main"
			className={cn(
				"shrink-0 px-4 pr-[max(1rem,env(safe-area-inset-right))] pb-[calc(16px+env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))]",
				className,
			)}
		>
			<div className="ui-raised shadow-float mx-auto flex max-w-[400px] items-center rounded-full p-1.5">
				<ul className="relative flex w-full items-center">
					<span
						aria-hidden
						className="bg-primary/10 pointer-events-none absolute top-1/2 left-0 z-0 h-[60px] w-1/3 rounded-full transition-transform duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
						style={{ transform: `translate3d(${activeIndex * 100}%, -50%, 0)` }}
					/>
					{TABS.map((tab) => (
						<li key={tab.to} className="relative z-10 min-w-0 flex-1">
							<Link
								to={tab.to}
								className="group/tab pressable text-muted-foreground data-[status=active]:text-primary flex min-h-[60px] w-full flex-col items-center justify-center gap-0.5 rounded-full px-1 text-xs leading-4 font-semibold transition-colors focus-visible:outline-none"
							>
								{({ isActive }) => (
									<>
										<span className="group-focus-visible/tab:outline-ring flex h-7 shrink-0 items-center justify-center rounded-full group-focus-visible/tab:outline-3 group-focus-visible/tab:outline-solid">
											{tab.icon({
												active: isActive,
												className: tab.to === "/ask" ? "size-7" : "size-[22px]",
											})}
										</span>
										<span>{tab.label}</span>
									</>
								)}
							</Link>
						</li>
					))}
				</ul>
			</div>
		</nav>
	);
}

export function SegmentedNav({ className }: { className?: string }) {
	return (
		<nav aria-label="Main" className={className}>
			<ul className="ui-track grid grid-cols-3 gap-1 rounded-full p-1">
				{TABS.map((tab) => (
					<li key={tab.to}>
						<Link
							to={tab.to}
							className="pressable text-caption text-muted-foreground hover:text-foreground data-[status=active]:ui-thumb data-[status=active]:text-foreground flex h-10 items-center justify-center gap-1.5 rounded-full border border-transparent font-semibold"
						>
							{({ isActive }) => (
								<>
									{tab.icon({ active: isActive, className: "size-4" })}
									{tab.label}
								</>
							)}
						</Link>
					</li>
				))}
			</ul>
		</nav>
	);
}
