import {
	ArrowRightIcon,
	ArrowUpIcon,
	ArrowUpRightIcon,
} from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { MiraAvatar } from "@/components/brand/mira-avatar";
import { MiraLogo } from "@/components/brand/mira-logo";
import {
	focus,
	heading,
	nudge,
	reveal,
	textLink,
	twoColumns,
	wrap,
} from "./styles";

const examples = [
	{
		question: "Can I get to Montparnasse step-free?",
		answer:
			"Where are you starting from, and when do you want to arrive? I’ll need both to check step-free options to Montparnasse.",
	},
	{
		question: "Plan a wheelchair-accessible trip to Gare de Lyon.",
		answer:
			"What’s your starting point? I can compare step-free routes to Gare de Lyon and flag transfers that depend on elevators.",
	},
	{
		question: "Is the elevator at Châtelet working?",
		answer:
			"Châtelet has several elevators. Which line and direction are you taking? In Mira, open Explore and select the elevator to check its latest report.",
	},
] as const;

const bubble =
	"my-[1.2rem] w-fit max-w-[91%] px-[1.3rem] py-[0.85rem] [overflow-wrap:anywhere] motion-safe:animate-[arrive_240ms_ease-out_backwards]";

export function Demo() {
	const [draft, setDraft] = useState("");
	const [exchange, setExchange] = useState<{
		question: string;
		answer: string;
	}>(examples[2]);
	return (
		<section
			className="bg-[#ffead8] py-[clamp(68px,6.6vw,104px)] max-[760px]:py-[3.65rem]"
			id="ask"
			aria-labelledby="ask-title"
		>
			<div
				className={`${wrap} ${twoColumns} ${reveal} grid-cols-[41%_51%] max-[1050px]:grid-cols-[38%_56%]`}
			>
				<div>
					<h2 id="ask-title" className={heading}>
						Ask Mira
					</h2>
					<p className="mt-4 mb-8 text-[clamp(1.1rem,1.5vw,1.35rem)] max-[760px]:mb-4 max-[760px]:text-center">
						Try a question to see how Mira can help.
					</p>
					{examples.map((item) => (
						<button
							type="button"
							key={item.question}
							className={`group flex w-full cursor-pointer items-center justify-between gap-[1em] border-b border-[#30102730] py-[0.95rem] text-left font-[620] tracking-normal hover:border-current hover:text-[#8b300a] aria-pressed:border-current aria-pressed:text-[#8b300a] motion-safe:transition-[color,border-color] motion-safe:duration-[180ms] ${focus}`}
							aria-pressed={item.question === exchange.question}
							onClick={() => {
								setExchange(item);
								setDraft("");
							}}
						>
							{item.question}
							<ArrowRightIcon
								aria-hidden
								className="shrink-0 motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out motion-safe:group-hover:translate-x-1 motion-safe:group-focus-visible:translate-x-1 motion-safe:group-aria-pressed:translate-x-1"
							/>
						</button>
					))}
				</div>
				<div className="text-[clamp(1rem,1.2vw,1.13rem)] leading-[1.55] tracking-normal max-[760px]:mt-10">
					<div className="flex items-center gap-[0.65rem] font-bold [&_img]:size-[3.3rem]">
						<MiraAvatar /> Mira{" "}
						<small className="ml-auto font-medium">Sample conversation</small>
					</div>
					<div role="status" aria-atomic="true">
						<div key={exchange.question}>
							<p
								className={`${bubble} ml-auto rounded-[1.55rem_1.55rem_0.3rem_1.55rem] bg-(--ink) text-(--cream)`}
							>
								{exchange.question}
							</p>
							<p
								className={`${bubble} rounded-[1.55rem_1.55rem_1.55rem_0.3rem] bg-[#fff9f0] [animation-delay:120ms]`}
							>
								{exchange.answer}
							</p>
						</div>
					</div>
					<form
						className="flex items-center gap-4 rounded-[1.5rem] bg-(--cream) px-4 py-[0.8rem] text-base shadow-[0_6px_24px_#a5431017] focus-within:shadow-[0_0_0_3px_var(--ink)] motion-safe:transition-shadow motion-safe:duration-[180ms] max-[760px]:gap-[0.6rem] max-[760px]:p-[0.68rem]"
						onSubmit={(event) => {
							event.preventDefault();
							const question = draft.trim();
							if (!question) return;
							const match = examples.find(
								(item) =>
									item.question.toLowerCase() === question.toLowerCase(),
							);
							setExchange(
								match ?? {
									question,
									answer:
										"Open Ask Mira to get an answer tailored to your trip.",
								},
							);
							setDraft("");
						}}
					>
						<MiraLogo className="[&_path]:fill-current [&_span]:hidden [&_svg]:h-[1.6em] max-[760px]:[&_svg]:h-[1.25em]" />
						<textarea
							className="[field-sizing:content] max-h-[8em] w-0 flex-1 resize-none border-l border-[#30102740] py-[0.28em] pr-0 pl-[1.1em] placeholder:text-(--soft) focus-visible:outline-none max-[760px]:pl-[0.6rem]"
							rows={2}
							onKeyDown={(event) => {
								if (
									event.key === "Enter" &&
									!event.shiftKey &&
									!event.nativeEvent.isComposing
								) {
									event.preventDefault();
									if (draft.trim()) event.currentTarget.form?.requestSubmit();
								}
							}}
							aria-label="Your question"
							required
							placeholder="Ask about a trip…"
							maxLength={300}
							value={draft}
							onChange={(event) => {
								setDraft(event.target.value);
							}}
						/>
						<button
							type="submit"
							className={`group cursor-pointer rounded-[0.72em] bg-(--orange) p-[0.6em] enabled:hover:shadow-[0_8px_20px_#30102729] disabled:cursor-default disabled:opacity-55 motion-safe:transition-[opacity,transform,box-shadow] motion-safe:duration-[180ms] motion-safe:enabled:hover:-translate-y-0.5 motion-safe:enabled:active:scale-[0.97] max-[760px]:p-[0.7rem] ${focus}`}
							disabled={!draft.trim()}
							aria-label="Send question"
						>
							<ArrowUpIcon
								aria-hidden
								weight="bold"
								className="text-[1.35em] motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out motion-safe:group-enabled:group-hover:-translate-y-0.5 motion-safe:group-enabled:group-focus-visible:-translate-y-0.5"
							/>
						</button>
					</form>
					<Link to="/ask" className={`${textLink} mt-[1.35rem] text-base`}>
						Open Ask Mira <ArrowUpRightIcon aria-hidden className={nudge} />
					</Link>
				</div>
			</div>
		</section>
	);
}
