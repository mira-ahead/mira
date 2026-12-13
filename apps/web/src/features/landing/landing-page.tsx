import {
	ArrowUpRightIcon,
	GithubLogoIcon,
	MapTrifoldIcon,
	PlusIcon,
} from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { MiraLogo } from "@/components/brand/mira-logo";
import { Demo } from "./demo";
import { Showcase } from "./showcase";
import "./landing.css";

function Github({ explore = false }: { explore?: boolean }) {
	return (
		<a className="repository" href="https://github.com/mira-ahead/mira">
			{!explore && <GithubLogoIcon weight="fill" aria-hidden />}
			{explore ? "Explore on GitHub" : "GitHub"}{" "}
			<ArrowUpRightIcon aria-hidden weight="bold" />
		</a>
	);
}
function OpenMira() {
	return (
		<Link className="open-mira" to="/journeys">
			Open Mira <ArrowUpRightIcon aria-hidden weight="bold" />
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
		<section className="questions wrap" id="faq" aria-labelledby="faq-title">
			<div className="outlook">
				<h2 id="faq-title">
					Before you go<span>.</span>
				</h2>
				<img
					loading="lazy"
					src="/landing/lookout.webp"
					alt="A traveller in a wheelchair and an orange cat watching the sun set over Paris."
				/>
			</div>
			<div>
				{questions.map(([question, answer]) => (
					<details key={question}>
						<summary>
							{question}
							<PlusIcon aria-hidden />
						</summary>
						<p>{answer}</p>
					</details>
				))}
			</div>
		</section>
	);
}

function OpenSource() {
	return (
		<section className="technology wrap" aria-labelledby="powered">
			<h2 id="powered">Powered by</h2>
			<div className="partners">
				<img alt="Mistral AI" src="/landing/mistral.svg" />
				<img alt="ClickHouse" src="/landing/clickhouse.svg" />
				<span>
					<img alt="" src="/landing/langfuse.svg" />
					<img alt="Langfuse" src="/landing/langfuse-text.svg" />
				</span>
			</div>
			<p>
				Born at the Mistral AI × ClickHouse hackathon in Paris.
				<br />
				Built in the open.
			</p>
			<Github explore />
		</section>
	);
}
export function LandingPage() {
	return (
		<div className="landing">
			<a className="skip" href="#intro">
				Skip to content
			</a>
			<header className="wrap">
				<MiraLogo className="wordmark" />
				<nav aria-label="Main">
					<a href="#how">How it works</a>
					<a href="#ask">Ask Mira</a>
					<a href="#faq">FAQ</a>
				</nav>
				<Github />
			</header>
			<main id="intro">
				<section className="sunset">
					<picture>
						<source media="(max-width: 900px)" srcSet="/landing/mobile.webp" />
						<img
							className="scene"
							src="/landing/sunset.webp"
							fetchPriority="high"
							alt="An orange cat and a wheelchair user overlook Paris at sunset."
						/>
					</picture>
					<div className="wrap intro">
						<h1>
							Every journey
							<br />
							deserves a way<span>.</span>
						</h1>
						<p>
							Plan step-free trips across Paris and check elevator availability
							before you leave.
						</p>
						<div className="hero-actions">
							<OpenMira />
							<Link to="/explore" className="map-link" preload={false}>
								<MapTrifoldIcon aria-hidden weight="bold" /> Elevator map
							</Link>
						</div>
					</div>
				</section>
				<Showcase />
				<Demo />
				<Questions />
				<OpenSource />
			</main>
			<footer className="wrap-night">
				<img
					className="scene"
					loading="lazy"
					src="/landing/nightfall.webp"
					alt="The orange cat sleeps above the lights of Paris."
				/>
				<div className="wrap">
					<h2>
						Where are we
						<br />
						going next?
					</h2>
					<div className="actions">
						<OpenMira />
						<Github />
					</div>
				</div>
			</footer>
		</div>
	);
}
