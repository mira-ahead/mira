import {
	ArrowUpRightIcon,
	BellIcon,
	CaretDownIcon,
	ElevatorIcon,
	WheelchairIcon,
} from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { LineBadge } from "@/components/transit/line-badge";
import {
	focus,
	heading,
	nudge,
	reveal,
	textLink,
	twoColumns,
	wrap,
} from "./styles";

const features = [
	{
		title: "Step-free routes",
		icon: WheelchairIcon,
		screen: "saved",
		copy: "Châtelet to Gare de Lyon takes three minutes on Line 14. The step-free route uses four elevators. Mira shows you which ones to check.",
	},
	{
		title: "Elevator forecasts",
		icon: ElevatorIcon,
		screen: "forecast",
		copy: "See the latest report for each elevator alongside an estimate for when you’ll reach it. A forecast can change, so check again before leaving.",
	},
	{
		title: "Journey alerts",
		icon: BellIcon,
		screen: "watch",
		copy: "Save your journey and turn on alerts. If an elevator on your route is reported out of service, Mira can notify you so you can review your options.",
	},
];

export function Showcase() {
	const [active, setActive] = useState(0);
	return (
		<section
			id="how"
			className={`${wrap} ${twoColumns} grid-cols-[46%_46%] grid-rows-[auto_1fr] items-start py-[clamp(72px,7vw,116px)] max-[1050px]:grid-cols-[45%_49%] max-[760px]:items-stretch max-[760px]:py-[3.65rem]`}
			aria-labelledby="plan"
		>
			<h2 id="plan" className={heading}>
				Plan with confidence
			</h2>
			<figure className="sticky top-[5vh] text-center [grid-area:1/1/3] max-[760px]:static max-[760px]:mt-[2.2rem] max-[760px]:mb-1">
				<div className="relative isolate grid min-h-[min(660px,78vh)] place-items-center py-[42px] max-[1050px]:min-h-0 max-[1050px]:py-[60px] max-[760px]:py-8">
					<img
						className="absolute inset-0 z-[-1] size-full rounded-[1.6rem] object-cover"
						loading="lazy"
						src="/landing/viaduct.webp"
						alt=""
					/>
					<div
						className="relative m-auto aspect-[390/824] w-[min(22vw,31vh,285px)] rounded-[16%/7.6%] bg-[#101010] shadow-[0_0_0_2px_#585452,0_0_0_4px_#d6cec4,0_0_0_6px_#292320,1vw_1.7vw_2.8vw_#48262040] before:absolute before:inset-[1%_2.1%] before:rounded-[inherit] before:bg-[#f98b56] after:absolute after:inset-[2%_36%_auto] after:h-[3.6%] after:rounded-full after:bg-[radial-gradient(circle_at_87%_48%,#273142_2%,#101013_4%,black_6%)] data-[screen=forecast]:before:bg-(--background) data-[screen=watch]:before:bg-(--background) max-[1050px]:w-[min(27vw,29vh)] max-[760px]:w-[min(48vw,224px)]"
						data-screen={features[active]?.screen}
					>
						{features.map(({ screen, title }, i) => (
							<img
								key={screen}
								className="absolute bottom-[1%] left-[2.1%] w-[95.8%] rounded-[0_0_14%_14%/0_0_7%_7%] transition-opacity duration-[400ms] aria-hidden:opacity-0 motion-reduce:duration-0"
								alt={`${title} in Mira`}
								aria-hidden={i !== active}
								src={`/landing/${screen}.webp`}
								loading="lazy"
							/>
						))}
					</div>
				</div>
				<figcaption className="mt-[1.35rem] flex flex-wrap items-center justify-center gap-x-[0.8rem] gap-y-[0.45rem] text-base font-[650] max-[760px]:text-[0.94rem]">
					<LineBadge
						size="md"
						withMode
						line={{
							id: "IDFM:C01384",
							mode: "metro",
							code: "14",
							color: "#640082",
							textColor: "#ffffff",
						}}
					/>
					<span>Châtelet → Gare de Lyon</span>
					<time
						className="text-[0.92em] font-medium text-(--soft)"
						dateTime="2026-12-13"
					>
						13 Dec 2026
					</time>
				</figcaption>
			</figure>
			<div
				className={`mt-[clamp(24px,2.9vw,44px)] border-t border-[#30102747] ${reveal}`}
			>
				{features.map(({ title, copy, icon: Icon, screen }, i) => (
					<div className="border-b border-[#30102747]" key={screen}>
						<h3 className="leading-[1.08] font-[760] tracking-[-0.045em]">
							<button
								type="button"
								className={`group grid w-full cursor-pointer grid-cols-[1.9em_auto_1em] items-center py-[clamp(22px,1.95vw,30px)] text-left text-[clamp(1.35rem,1.83vw,1.65rem)] leading-[1.1] tracking-[-0.028em] hover:text-[#943607] motion-safe:transition-colors motion-safe:duration-[180ms] max-[760px]:text-[1.35rem] ${focus}`}
								aria-expanded={active === i}
								aria-disabled={active === i}
								aria-controls={screen}
								onClick={() => setActive(i)}
							>
								<Icon
									aria-hidden
									className="text-[1.16em] text-(--rust) group-aria-expanded:motion-safe:animate-[mira-select_320ms_ease-out]"
								/>
								{title}
								<CaretDownIcon
									weight="bold"
									aria-hidden
									className="text-[0.7em] transition-transform duration-300 group-aria-expanded:rotate-180 motion-reduce:duration-0"
								/>
							</button>
						</h3>
						<div
							id={screen}
							className="grid grid-rows-[1fr] transition-[grid-template-rows,opacity] duration-[320ms] aria-hidden:grid-rows-[0fr] aria-hidden:opacity-0 motion-reduce:duration-0"
							aria-hidden={active !== i}
						>
							<p className="overflow-hidden pr-4 pl-[clamp(2.565rem,3.477vw,3.135rem)] text-[clamp(1rem,1.26vw,1.15rem)] leading-[1.6] tracking-normal text-(--soft) after:block after:h-[1.9rem] max-[760px]:pr-0 max-[760px]:pl-[2.565rem]">
								{copy}
							</p>
						</div>
					</div>
				))}
				<Link
					className={`${textLink} mt-8`}
					to="/plan"
					search={{
						from: "stop_area:IDFM:71264",
						fromName: "Châtelet",
						to: "stop_area:IDFM:73626",
						toName: "Gare de Lyon",
					}}
				>
					Plan this trip in Mira{" "}
					<ArrowUpRightIcon aria-hidden weight="bold" className={nudge} />
				</Link>
			</div>
		</section>
	);
}
