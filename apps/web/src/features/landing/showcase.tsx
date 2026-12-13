import {
	BellIcon,
	CaretDownIcon,
	ElevatorIcon,
	PauseIcon,
	PlayIcon,
	WheelchairIcon,
} from "@phosphor-icons/react";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import { LineBadge } from "@/components/transit/line-badge";
import { delay, Words } from "./motion";
import { focus, heading, twoColumns, wrap } from "./styles";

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
		screen: "explore",
		alt: "Explore map of Châtelet showing the reported status of two Line 14 elevators.",
		copy: "Check the latest elevator reports on the map. Select an elevator from the list to see its estimated availability for the next 24 hours.",
	},
	{
		title: "Journey alerts",
		icon: BellIcon,
		screen: "watch",
		copy: "Save your journey and turn on alerts. If an elevator on your route is reported out of service, Mira can notify you so you can review your options.",
	},
];

const SLIDE_MS = 6000;

export function Showcase() {
	const [active, setActive] = useState(0);
	const [paused, setPaused] = useState(
		() => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
	);
	const [inView, setInView] = useState(false);
	const figure = useRef<HTMLElement>(null);
	const running = !paused && inView;

	useEffect(() => {
		const el = figure.current;
		if (!el || !("IntersectionObserver" in window)) return;
		const observer = new IntersectionObserver(([entry]) =>
			setInView(entry?.isIntersecting ?? false),
		);
		observer.observe(el);
		return () => observer.disconnect();
	}, []);
	const phone = useRef<HTMLDivElement>(null);

	// Gentle pointer-driven tilt; skipped for touch and reduced motion.
	const tilt = (event: PointerEvent<HTMLDivElement>) => {
		const el = phone.current;
		if (
			!el ||
			event.pointerType !== "mouse" ||
			window.matchMedia("(prefers-reduced-motion: reduce)").matches
		)
			return;
		const box = event.currentTarget.getBoundingClientRect();
		const x = (event.clientX - box.left) / box.width - 0.5;
		const y = (event.clientY - box.top) / box.height - 0.5;
		el.style.transform = `perspective(1100px) rotateY(${x * 9}deg) rotateX(${y * -7}deg)`;
	};
	const untilt = () => {
		if (phone.current) phone.current.style.transform = "";
	};
	return (
		<section
			id="how"
			className={`${wrap} ${twoColumns} grid-cols-[46%_46%] grid-rows-[auto_1fr] items-start py-[clamp(96px,11vw,176px)] max-[1050px]:grid-cols-[45%_49%] max-[760px]:items-stretch max-[760px]:py-[3.65rem]`}
			aria-labelledby="plan"
		>
			<h2 id="plan" data-reveal="words" className={heading}>
				<Words text="Plan with confidence" />
			</h2>
			<figure
				ref={figure}
				data-reveal=""
				style={delay(150)}
				className="sticky top-[5vh] text-center [grid-area:1/1/3] max-[760px]:static max-[760px]:mt-[2.2rem] max-[760px]:mb-1"
			>
				<div
					onPointerMove={tilt}
					onPointerLeave={untilt}
					className="relative isolate grid min-h-[min(660px,78vh)] place-items-center py-[42px] max-[1050px]:min-h-0 max-[1050px]:py-[60px] max-[760px]:py-8"
				>
					<img
						className="absolute inset-0 z-[-1] size-full rounded-[1.6rem] object-cover"
						loading="lazy"
						src="/landing/scenes/viaduct.webp"
						alt=""
					/>
					<div
						ref={phone}
						className="relative m-auto aspect-[390/824] w-[min(22vw,31vh,285px)] rounded-[16%/7.6%] bg-[#101010] shadow-[0_0_0_2px_#585452,0_0_0_4px_#d6cec4,0_0_0_6px_#292320,1vw_1.7vw_2.8vw_#48262040] [transition:transform_300ms_ease-out] before:absolute before:inset-[1%_2.1%] before:rounded-[inherit] before:bg-[#f98b56] after:absolute after:inset-[2%_36%_auto] after:h-[3.6%] after:rounded-full after:bg-[radial-gradient(circle_at_87%_48%,#273142_2%,#101013_4%,black_6%)] data-[screen=explore]:before:bg-(--background) data-[screen=watch]:before:bg-(--background) motion-reduce:transition-none max-[1050px]:w-[min(27vw,29vh)] max-[760px]:w-[min(48vw,224px)]"
						data-screen={features[active]?.screen}
					>
						{features.map(({ screen, title, alt }, i) => (
							<img
								key={screen}
								className="absolute bottom-[1%] left-[2.1%] w-[95.8%] rounded-[0_0_14%_14%/0_0_7%_7%] transition-opacity duration-[400ms] aria-hidden:opacity-0 motion-reduce:duration-0"
								alt={alt ?? `${title} in Mira`}
								aria-hidden={i !== active}
								src={`/landing/screens/${screen}.webp`}
							/>
						))}
					</div>
				</div>
				<div className="mt-4 flex items-center gap-3 px-1">
					<div className="flex flex-1 gap-2" aria-hidden="true">
						{features.map(({ screen }, i) => (
							<div
								key={screen}
								className="h-[3px] flex-1 overflow-hidden rounded-full bg-[#30102726]"
							>
								<div
									key={i === active ? `run-${active}` : `idle-${i}`}
									className="h-full origin-left rounded-full bg-(--rust)"
									style={{
										transform: i < active ? "none" : "scaleX(0)",
										animation:
											i === active && !paused
												? `mira-fill ${SLIDE_MS}ms linear forwards`
												: undefined,
										animationPlayState: running ? "running" : "paused",
									}}
									onAnimationEnd={() =>
										i === active && setActive((active + 1) % features.length)
									}
								/>
							</div>
						))}
					</div>
					<button
						type="button"
						onClick={() => setPaused((value) => !value)}
						aria-label={paused ? "Play slideshow" : "Pause slideshow"}
						className={`grid size-7 cursor-pointer place-items-center rounded-full text-(--ink) hover:bg-[#3010271a] ${focus}`}
					>
						{paused ? (
							<PlayIcon weight="fill" aria-hidden className="size-3.5" />
						) : (
							<PauseIcon weight="fill" aria-hidden className="size-3.5" />
						)}
					</button>
				</div>
				<figcaption className="mt-[1.1rem] flex flex-wrap items-center justify-center gap-x-[0.8rem] gap-y-[0.45rem] text-base font-[650] max-[760px]:text-[0.94rem]">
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
			<div className="mt-[clamp(24px,2.9vw,44px)] border-t border-[#30102747]">
				{features.map(({ title, copy, icon: Icon, screen }, i) => (
					<div
						className="border-b border-[#30102747]"
						key={screen}
						data-reveal=""
						style={delay(250 + i * 120)}
					>
						<h3 className="leading-[1.08] font-[760] tracking-[-0.045em]">
							<button
								type="button"
								className={`group grid w-full cursor-pointer grid-cols-[1.9em_auto_1em] items-center py-[clamp(22px,1.95vw,30px)] text-left text-[clamp(1.35rem,1.83vw,1.65rem)] leading-[1.1] tracking-[-0.028em] hover:text-(--rust) motion-safe:transition-colors motion-safe:duration-[180ms] max-[760px]:text-[1.35rem] ${focus}`}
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
			</div>
		</section>
	);
}
