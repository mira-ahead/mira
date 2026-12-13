import {
	ArrowRightIcon,
	ArrowUpIcon,
	ArrowUpRightIcon,
} from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { MiraAvatar } from "@/components/brand/mira-avatar";
import { MiraLogo } from "@/components/brand/mira-logo";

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

export function Demo() {
	const [draft, setDraft] = useState("");
	const [exchange, setExchange] = useState<{
		question: string;
		answer: string;
	}>(examples[2]);
	return (
		<section className="demo" id="ask" aria-labelledby="ask-title">
			<div className="wrap">
				<div className="examples">
					<h2 id="ask-title">
						Ask Mira<span>.</span>
					</h2>
					<p>Try a question to see how Mira can help.</p>
					{examples.map((item) => (
						<button
							type="button"
							key={item.question}
							aria-pressed={item.question === exchange.question}
							onClick={() => {
								setExchange(item);
								setDraft("");
							}}
						>
							{item.question}
							<ArrowRightIcon aria-hidden />
						</button>
					))}
				</div>
				<div className="conversation">
					<div className="demo-label">
						<MiraAvatar /> Mira <small>Sample conversation</small>
					</div>
					<div role="status" aria-atomic="true">
						<div className="exchange" key={exchange.question}>
							<p>{exchange.question}</p>
							<p>{exchange.answer}</p>
						</div>
					</div>
					<form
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
						<MiraLogo className="demo-mark" />
						<textarea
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
							disabled={!draft.trim()}
							aria-label="Send question"
						>
							<ArrowUpIcon aria-hidden weight="bold" />
						</button>
					</form>
					<Link to="/ask">
						Open Ask Mira <ArrowUpRightIcon aria-hidden />
					</Link>
				</div>
			</div>
		</section>
	);
}
