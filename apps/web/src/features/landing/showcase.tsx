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
		<section id="how" className="showcase wrap" aria-labelledby="plan">
			<h2 id="plan">
				Plan with confidence<span>.</span>
			</h2>
			<figure>
				<div className="backdrop">
					<img
						className="metro"
						loading="lazy"
						src="/landing/viaduct.webp"
						alt=""
					/>
					<div className="phone" data-screen={features[active]?.screen}>
						{features.map(({ screen, title }, i) => (
							<img
								key={screen}
								alt={`${title} in Mira`}
								aria-hidden={i !== active}
								src={`/landing/${screen}.webp`}
								loading="lazy"
							/>
						))}
					</div>
				</div>
				<figcaption>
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
					<time dateTime="2026-12-13">13 Dec 2026</time>
				</figcaption>
			</figure>
			<div className="features">
				{features.map(({ title, copy, icon: Icon, screen }, i) => (
					<div className="feature" key={screen}>
						<h3>
							<button
								type="button"
								aria-expanded={active === i}
								aria-disabled={active === i}
								aria-controls={screen}
								onClick={() => setActive(i)}
							>
								<Icon aria-hidden />
								{title}
								<CaretDownIcon weight="bold" aria-hidden />
							</button>
						</h3>
						<div id={screen} aria-hidden={active !== i}>
							<p>{copy}</p>
						</div>
					</div>
				))}
				<Link
					className="try-trip"
					to="/plan"
					search={{
						from: "stop_area:IDFM:71264",
						fromName: "Châtelet",
						to: "stop_area:IDFM:73626",
						toName: "Gare de Lyon",
					}}
				>
					Plan this trip in Mira <ArrowUpRightIcon aria-hidden weight="bold" />
				</Link>
			</div>
		</section>
	);
}
