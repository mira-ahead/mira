import {
	ArrowUpRightIcon,
	MapTrifoldIcon,
	PlusIcon,
} from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { MiraLogo } from "@/components/brand/mira-logo";
import { Demo } from "./demo";
import { delay, useOverscrollColor, useReveal, Words } from "./motion";
import { Showcase } from "./showcase";
import { focus, nudge, press, ring, twoColumns, wrap } from "./styles";
import "./landing.css";

function OpenMira({
	onDark = false,
	compact = false,
}: {
	onDark?: boolean;
	compact?: boolean;
}) {
	return (
		<Link
			className={`group flex w-fit items-center gap-[0.48em] rounded-[5em] ${
				compact
					? "justify-self-end px-4 py-[0.65rem] text-base max-[620px]:text-[0.94rem] max-[380px]:px-3 max-[380px]:text-[0.875rem]"
					: "px-[1.65em] py-[0.86em] text-[clamp(1.05rem,1.32vw,1.375rem)]"
			} leading-[1.25] font-bold [&_svg]:text-[1.04em] ${press} ${ring} ${
				onDark
					? "bg-(--cream) text-(--ink) focus-visible:outline-(--cream) max-[380px]:px-[1.05rem]"
					: "bg-(--ink) text-(--cream) focus-visible:outline-(--ink)"
			}`}
			to="/journeys"
		>
			Open Mira <ArrowUpRightIcon aria-hidden weight="bold" className={nudge} />
		</Link>
	);
}

const questions = [
	[
		"Does step-free mean every elevator will work?",
		"A step-free route avoids stairs, but an elevator can break down. Mira shows the latest reports it has and flags missing information. Check again before you leave.",
	],
	[
		"How far can I trust a forecast?",
		"Mira estimates availability for the time you expect to reach each elevator. Open a forecast to see its range and when it was updated. A current outage report is a reason to reconsider the route, even if the forecast looks good.",
	],
	[
		"What if an elevator is out of service?",
		"Open your saved journey and review the affected station. Mira can suggest another route when it finds one. If it can’t verify an alternative, try a different departure time.",
	],
	[
		"Do I need an account?",
		"No. Full journeys stay in this browser. If you enable alerts, Mira keeps your device subscription and the trip details needed to monitor disruptions until you turn alerts off or your journey ends.",
	],
] as const;

function Questions() {
	return (
		<section
			className={`${wrap} ${twoColumns} grid-cols-[46%_46%] items-start border-b border-[#30102733] pt-[clamp(96px,11vw,176px)] pb-[clamp(64px,7vw,112px)] max-[1050px]:grid-cols-[45%_49%] max-[760px]:pt-[3.65rem] max-[760px]:pb-[3.65rem]`}
			id="faq"
			aria-labelledby="faq-title"
		>
			<div
				data-reveal="scale"
				className="relative overflow-hidden rounded-[1.6rem] max-[760px]:mb-[1.2rem]"
			>
				<h2
					id="faq-title"
					data-reveal="words"
					style={delay(200)}
					className="absolute inset-x-0 top-[10%] z-10 text-center text-[clamp(2.1rem,3.3vw,3.25rem)] leading-[1.09] font-[760] tracking-[-0.045em] max-[760px]:text-balance"
				>
					<Words text="Before you go" />
				</h2>
				<img
					className="drift aspect-[1.48] w-full object-cover"
					loading="lazy"
					src="/landing/lookout.webp"
					alt="A traveller in a wheelchair and an orange cat watching the sun set over Paris."
				/>
			</div>
			<div>
				{questions.map(([question, answer], index) => (
					<details
						key={question}
						name="faq"
						data-reveal=""
						style={delay(index * 110)}
						className="group border-b border-[#30102733] motion-safe:[&::details-content]:h-0 motion-safe:[&::details-content]:overflow-clip motion-safe:[&::details-content]:transition-[block-size,content-visibility] motion-safe:[&::details-content]:transition-discrete motion-safe:[&::details-content]:duration-[240ms] motion-safe:[&::details-content]:ease-[ease] motion-safe:[&::details-content]:[interpolate-size:allow-keywords] motion-safe:open:[&::details-content]:h-auto"
					>
						<summary
							className={`flex cursor-pointer list-none items-center justify-between gap-[1em] py-6 text-[clamp(1.1rem,1.55vw,1.45rem)] leading-[1.25] font-semibold hover:text-[#8b300a] motion-safe:transition-colors motion-safe:duration-[180ms] [&::-webkit-details-marker]:hidden ${focus}`}
						>
							{question}
							<PlusIcon
								aria-hidden
								className="shrink-0 group-open:rotate-45 motion-safe:transition-transform motion-safe:duration-[240ms] motion-safe:ease-out"
							/>
						</summary>
						<p className="pr-[2em] pb-[1.6rem] leading-[1.65] tracking-normal text-(--soft) motion-safe:group-open:animate-[arrive_220ms_ease-out]">
							{answer}
						</p>
					</details>
				))}
			</div>
		</section>
	);
}

function OpenSource() {
	return (
		<section
			className={`${wrap} pt-[clamp(64px,7vw,112px)] pb-[clamp(96px,11vw,176px)] text-center text-[clamp(1rem,1.25vw,1.2rem)] max-[760px]:pt-[3.65rem] max-[760px]:pb-[3.65rem]`}
			aria-labelledby="powered"
		>
			<h2
				id="powered"
				data-reveal="fade"
				className="[font-size:inherit] [line-height:inherit] font-[650] tracking-[-0.03em]"
			>
				Powered by
			</h2>
			<div className="mt-[2.7vw] mb-[3.3vw] flex items-center justify-center gap-[5vw] text-[min(2.3vw,32px)] font-bold tracking-[-0.06em] max-[760px]:my-[7vw] max-[760px]:gap-[4vw] max-[760px]:text-[3.6vw]">
				{[
					["Mistral AI", "mistral", "h-[1.48em]"],
					["ClickHouse", "clickhouse", "h-[1.32em]"],
					["Langfuse", "langfuse", "h-[1.5em]"],
				].map(([name, file, height], index) => (
					<div key={file} data-reveal="" style={delay(150 + index * 130)}>
						<img
							className={`${height} w-auto hover:[transform:translateY(-4px)] motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out`}
							alt={name}
							src={`/landing/${file}.svg`}
						/>
					</div>
				))}
			</div>
			<p
				data-reveal="fade"
				style={delay(550)}
				className="max-[760px]:mx-auto max-[760px]:max-w-[22em] max-[760px]:text-balance"
			>
				Born at the{" "}
				<a
					href="https://luma.com/clickh-mistral-hack-paris"
					target="_blank"
					rel="noopener noreferrer"
					className={`underline decoration-current/35 underline-offset-[0.22em] hover:decoration-current motion-safe:transition-[text-decoration-color] motion-safe:duration-200 ${focus}`}
				>
					Mistral AI × ClickHouse hackathon
					<span className="sr-only"> (opens in a new tab)</span>
				</a>{" "}
				in Paris.
				<br />
				<a
					href="https://github.com/mira-ahead/mira"
					target="_blank"
					rel="noopener noreferrer"
					className={`underline decoration-current/35 underline-offset-[0.22em] hover:decoration-current motion-safe:transition-[text-decoration-color] motion-safe:duration-200 ${focus}`}
				>
					Built in the open
					<span className="sr-only"> on GitHub (opens in a new tab)</span>
				</a>
				.
			</p>
		</section>
	);
}

export function LandingPage() {
	const root = useReveal();
	useOverscrollColor();
	return (
		<div
			ref={root}
			className="landing bg-(--cream) [font-family:'Plus_Jakarta_Sans',var(--font-sans)] [font-feature-settings:normal] leading-[1.55] font-medium tracking-normal text-(--ink) [--cream:#fffcf7] [--gutter:max(6vw,calc((100vw_-_1200px)/2))] [--ink:#271526] [--orange:#ff8a3d] [--rust:#a63805] [--soft:#513d48] max-[760px]:[--gutter:6vw]"
		>
			<a
				className="absolute top-[-10rem] left-4 z-[3] bg-white p-4 focus:top-4"
				href="#intro"
			>
				Skip to content
			</a>
			<header className="absolute inset-x-0 top-0 z-[1] mx-auto grid w-[87%] grid-cols-[1fr_auto_1fr] items-center pt-[max(clamp(20px,2vw,34px),env(safe-area-inset-top))] text-(--ink) max-[900px]:flex max-[900px]:justify-between max-[900px]:pt-[max(1.25rem,env(safe-area-inset-top))] max-[620px]:w-[90%]">
				<MiraLogo className="w-fit gap-[0.22em] text-[1.75rem] max-[900px]:text-[1.45rem] max-[380px]:text-[1.3rem] [&_path]:fill-current [&_svg]:h-[0.85em] [&>span:first-of-type]:text-[1em] [&>span:first-of-type]:leading-none [&>span:first-of-type]:font-extrabold [&>span:first-of-type]:tracking-[-0.04em]" />
				<nav
					aria-label="Main"
					className="flex items-center gap-[clamp(24px,3vw,50px)] text-base font-[680] tracking-[-0.01em] max-[900px]:gap-4 max-[620px]:text-[0.94rem] max-[380px]:text-[0.875rem]"
				>
					{[
						["#how", "How it works"],
						["#ask", "Ask Mira"],
						["#faq", "FAQ"],
					].map(([href, label]) => (
						<a
							key={href}
							href={href}
							className={`relative py-[0.5em] after:absolute after:inset-x-0 after:bottom-[0.25em] after:h-0.5 after:origin-left after:scale-x-0 after:bg-current hover:after:scale-x-100 focus-visible:after:scale-x-100 motion-safe:after:transition-transform motion-safe:after:duration-200 motion-safe:after:ease-out max-[620px]:not-first:hidden ${focus}`}
						>
							{label}
						</a>
					))}
				</nav>
				<OpenMira compact />
			</header>
			<main id="intro">
				<section className="relative isolate min-h-[59.5vw] overflow-hidden bg-[#f6a69a] max-[900px]:bg-[#fbd5c5] max-[900px]:text-center">
					<picture>
						<source media="(max-width: 900px)" srcSet="/landing/mobile.webp" />
						<img
							className="hero-in absolute inset-0 z-[-2] size-full object-cover object-top max-[900px]:top-auto max-[900px]:bottom-0 max-[900px]:h-auto max-[900px]:[mask-image:linear-gradient(transparent,#000_16%)]"
							src="/landing/sunset.webp"
							fetchPriority="high"
							alt="An orange cat and a wheelchair user overlook Paris at sunset."
						/>
					</picture>
					<div className="mx-auto w-[87%] pt-[clamp(110px,9.6vw,240px)] pb-[23vw] max-[900px]:pt-[clamp(108px,15vw,145px)] max-[900px]:pb-[78vw] max-[620px]:w-[90%] max-[620px]:pt-[max(105px,23vw)] max-[620px]:pb-[80vw] min-[901px]:max-[1150px]:pt-[10vw] min-[901px]:max-[1150px]:pb-[26vw]">
						<h1
							data-reveal="words"
							style={delay(150)}
							className={
								"text-[clamp(3.35rem,5.95vw,10rem)] leading-[1.055] font-[760] tracking-[-0.045em] text-(--ink) max-[900px]:text-[10vw] max-[900px]:leading-[1.1] max-[620px]:text-[10.45vw] min-[901px]:max-[1150px]:text-[5.7vw]"
							}
						>
							<Words text={"Every journey\ndeserves a way"} />
						</h1>
						<p
							data-reveal=""
							style={delay(550)}
							className={
								"mt-[1.65vw] mb-[1.95vw] max-w-[23em] text-[clamp(1.125rem,1.52vw,2rem)] leading-[1.48] text-balance max-[900px]:mx-auto max-[900px]:mt-[1.45rem] max-[900px]:mb-[1.7rem] max-[900px]:text-[clamp(1.0625rem,3vw,1.35rem)] max-[620px]:max-w-[22em] max-[620px]:text-[1.065rem] min-[901px]:max-[1150px]:max-w-[22em] min-[901px]:max-[1150px]:text-[1.08rem]"
							}
						>
							Plan step-free trips across Paris and check elevator availability
							before you leave.
						</p>
						<div
							data-reveal=""
							style={delay(700)}
							className={
								"flex flex-wrap items-stretch gap-4 max-[900px]:justify-center max-[620px]:gap-[0.65rem] max-[620px]:[&_a]:px-[1.15em] max-[620px]:[&_a]:py-[0.85em] max-[620px]:[&_a]:text-base max-[620px]:[&_a]:leading-[1.35] max-[380px]:[&_a]:gap-[0.35rem] max-[380px]:[&_a]:px-3 max-[380px]:[&_a]:py-[0.85rem]"
							}
						>
							<OpenMira />
							<Link
								to="/explore"
								preload={false}
								className={`flex items-center gap-[0.55rem] rounded-[4rem] bg-(--cream) px-[1.4em] py-[0.7em] text-[clamp(1rem,1.2vw,1.25rem)] font-bold shadow-[0_2px_10px_#27152612] max-[620px]:border max-[620px]:border-[#674c5a] ${press} ${focus}`}
							>
								<MapTrifoldIcon
									aria-hidden
									weight="bold"
									className="text-[1.25em] max-[380px]:hidden"
								/>{" "}
								Elevator map
							</Link>
						</div>
					</div>
				</section>
				<Showcase />
				<Demo />
				<Questions />
				<OpenSource />
			</main>
			<footer className="relative isolate overflow-hidden bg-[#17184f] py-[7vw] text-(--cream) max-[760px]:overflow-hidden max-[760px]:pt-[11vw] max-[760px]:pb-[51vw]">
				<img
					className="rise absolute inset-0 z-[-2] size-full object-cover max-[760px]:top-auto max-[760px]:left-auto max-[760px]:h-auto max-[760px]:w-[171%] max-[760px]:max-w-none max-[760px]:[mask-image:linear-gradient(transparent,#000_30%)]"
					loading="lazy"
					src="/landing/nightfall.webp"
					alt="The orange cat sleeps above the lights of Paris."
				/>
				<div className="mx-auto w-[87%] max-[620px]:w-[90%]">
					<h2
						data-reveal="words"
						className="text-[min(4.5vw,80px)] leading-[1.08] font-[760] tracking-[-0.045em] max-[760px]:text-center max-[760px]:text-[9.3vw] max-[760px]:text-balance"
					>
						<Words text={"Where are we\ngoing next?"} />
					</h2>
					<div
						data-reveal=""
						style={delay(450)}
						className="mt-[3.2vw] flex items-center gap-[2.4vw] text-[1.1rem] max-[760px]:mt-[6vw] max-[760px]:gap-[7vw] max-[380px]:gap-4 max-[380px]:text-base"
					>
						<OpenMira onDark />
					</div>
				</div>
			</footer>
		</div>
	);
}
