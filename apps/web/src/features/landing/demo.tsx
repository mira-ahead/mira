import { ArrowUpRightIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { type CSSProperties, type ReactNode, useEffect, useRef } from "react";
import { LineBadge } from "@/components/transit/line-badge";
import { heading, nudge, textLink } from "./styles";
import "./conversation.css";

function typed(words: ReactNode[]) {
	return words.map((word, index) => (
		<span
			key={index}
			className="ask-word"
			style={{ "--i": index } as CSSProperties}
		>
			{word}{" "}
		</span>
	));
}

const question =
	"I use a wheelchair. How do I get from Châtelet to Gare de Lyon?".split(" ");
const advice =
	"toward Aéroport d’Orly. Check the elevators at both stations before you leave.".split(
		" ",
	);

export function Demo() {
	const scene = useRef<HTMLElement>(null);

	useEffect(() => {
		const section = scene.current;
		if (
			!section ||
			!("IntersectionObserver" in window) ||
			window.matchMedia("(prefers-reduced-motion: reduce)").matches
		)
			return;
		const observer = new IntersectionObserver((entries) => {
			if (!entries.some((entry) => entry.isIntersecting)) return;
			if (section.hasAttribute("data-sequence"))
				section.setAttribute("data-sequence", "play");
			observer.disconnect();
		});
		section.setAttribute("data-sequence", "ready");
		observer.observe(section);
		return () => observer.disconnect();
	}, []);

	return (
		<section
			id="ask"
			ref={scene}
			aria-labelledby="ask-title"
			className="ask-scene relative isolate flex min-h-[50vw] items-center overflow-hidden bg-[#ffdfbe] max-[700px]:flex-col"
		>
			<div className="mx-auto w-[87%] py-[clamp(96px,11vw,176px)] max-[700px]:pt-12 max-[700px]:pb-8 max-[620px]:w-[90%]">
				<div className="w-[39%] text-[clamp(1rem,1.48vw,1.9rem)] leading-[1.4] max-[1050px]:w-[45%] max-[700px]:mx-auto max-[700px]:w-full max-[700px]:max-w-[28rem]">
					<div className="ask-intro">
						<h2
							id="ask-title"
							className={`${heading} min-[701px]:max-[760px]:text-left`}
						>
							Ask Mira
						</h2>
						<p className="mt-4 text-(--soft) max-[700px]:text-center">
							Example conversation
						</p>
					</div>
					<div className="my-[1.35em] grid gap-[1em]">
						<p className="ask-question ml-auto w-fit max-w-[85%] rounded-[1.5em_1.5em_0.45em_1.5em] bg-(--ink) px-[1.2em] py-[0.8em] text-white shadow-sm max-[1050px]:max-w-[92%]">
							<span className="sr-only">You: </span>
							{typed(question)}
						</p>
						<div className="relative">
							<div className="ask-typing" aria-hidden="true">
								<span />
								<span />
								<span />
							</div>
							<p className="ask-answer w-fit max-w-[96%] rounded-[1.5em_1.5em_1.5em_0.45em] bg-(--cream) px-[1.2em] py-[0.8em] shadow-[0_3px_10px_#57271312]">
								<span className="sr-only">Mira: </span>
								{typed([
									"Take",
									<span key="line" className="whitespace-nowrap">
										Line{" "}
										<span className="inline-flex align-middle">
											<LineBadge
												size="md"
												line={{
													id: "IDFM:C01384",
													mode: "metro",
													code: "14",
													color: "#640082",
													textColor: "#ffffff",
												}}
											/>
										</span>
									</span>,
									...advice,
								])}
							</p>
						</div>
					</div>
					<Link
						to="/ask"
						className={`ask-link ${textLink}`}
						onFocus={() => scene.current?.removeAttribute("data-sequence")}
						onAnimationEnd={() =>
							scene.current?.removeAttribute("data-sequence")
						}
					>
						Open Ask Mira{" "}
						<ArrowUpRightIcon weight="bold" aria-hidden className={nudge} />
					</Link>
				</div>
			</div>
			<picture className="absolute inset-0 -z-10 max-[700px]:static max-[700px]:w-full">
				<source
					media="(max-width: 700px)"
					srcSet="/landing/scenes/metro-mobile.webp"
				/>
				<img
					alt=""
					loading="lazy"
					decoding="async"
					width="1774"
					height="887"
					src="/landing/scenes/metro.webp"
					srcSet="/landing/scenes/metro-small.webp 1152w, /landing/scenes/metro.webp 1774w"
					sizes="100vw"
					className="drift ask-drift size-full object-cover object-center max-[700px]:aspect-[1028/887] max-[700px]:h-auto min-[701px]:[mask-image:linear-gradient(to_right,transparent,#000_8%)]"
				/>
			</picture>
		</section>
	);
}
