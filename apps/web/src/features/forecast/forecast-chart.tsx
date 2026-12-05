import { useId } from "react";

import type { Forecast } from "./api/get-forecast";
import { formatPercent, formatTime, parisHour } from "./format";

// Ported from the prototype's chart, without its "Reported" point: our series starts at the first forecast hour.
const W = 340;
const H = 200;
const M = { top: 18, right: 16, bottom: 34, left: 38 };

/**
 * Estimate = dashed median with a shaded low to high band. Labels and line
 * styles carry the meaning, not color alone.
 */
export function ForecastChart({ forecast }: { forecast: Forecast }) {
	const titleId = useId();
	const descId = useId();
	const { hours, at } = forecast;
	const first = hours[0]?.hour ?? at;
	const t0 = Date.parse(first);
	const t1 = Date.parse(hours.at(-1)?.hour ?? at);
	// `at` can sit inside the last hour, after its point: keep the marker in the plot.
	const x = (time: number) =>
		M.left +
		((Math.min(time, t1) - t0) / (t1 - t0 || 1)) * (W - M.left - M.right);
	const y = (value: number) => M.top + (1 - value) * (H - M.top - M.bottom);
	const point = (iso: string, value: number) =>
		`${x(Date.parse(iso)).toFixed(1)},${y(value).toFixed(1)}`;

	const median = hours
		.map((h, i) => `${i ? "L" : "M"}${point(h.hour, h.median)}`)
		.join(" ");
	const band = `${hours
		.map((h, i) => `${i ? "L" : "M"}${point(h.hour, h.high)}`)
		.join(" ")} ${[...hours]
		.reverse()
		.map((h) => `L${point(h.hour, h.low)}`)
		.join(" ")} Z`;

	const lowest = hours.reduce((min, h) => (h.median < min.median ? h : min), {
		hour: at,
		median: forecast.median,
	});
	const tx = x(Date.parse(at));
	const ty = y(forecast.median);
	const now = Date.now();
	const nowX = now > t0 && now < t1 ? x(now) : null;
	// "Now" goes to the end of its line that the median (and, next to it, the
	// marker and its value) leaves free, and past the marker line, so it stays readable.
	const nowNearAt = nowX !== null && Math.abs(nowX - tx) < 48;
	const topTaken =
		y(hours[0]?.median ?? 0) < H / 2 || (nowNearAt && ty < H / 2);
	const nowY = topTaken ? H - M.bottom - 5 : M.top + 8;
	// Every 6 hours (3 in the prototype, too tight for 24 hours), clear of the first and `at` labels.
	const ticks = [
		{ iso: first, strong: false },
		...hours
			.filter(
				(h) =>
					parisHour(h.hour) % 6 === 0 &&
					Math.abs(x(Date.parse(h.hour)) - tx) > 46 &&
					x(Date.parse(h.hour)) - M.left > 74,
			)
			.map((h) => ({ iso: h.hour, strong: false })),
		{ iso: at, strong: true },
	].filter((_, i) => i > 0 || Math.abs(tx - M.left) > 46);

	return (
		<figure>
			<svg
				viewBox={`0 0 ${W} ${H}`}
				className="w-full"
				role="img"
				aria-labelledby={titleId}
				aria-describedby={descId}
			>
				<title id={titleId}>Estimated elevator availability over time</title>
				<desc id={descId}>
					{`Predicted for ${formatTime(at)}: ${formatPercent(forecast.median)} estimated availability, likely range ${formatPercent(forecast.low)} to ${formatPercent(forecast.high)}. Lowest estimate: ${formatPercent(lowest.median)} at ${formatTime(lowest.hour)}.`}
				</desc>
				{[0, 0.5, 1].map((g) => (
					<g key={g}>
						<line
							x1={M.left}
							x2={W - M.right}
							y1={y(g)}
							y2={y(g)}
							stroke="var(--hairline)"
							strokeWidth={1}
						/>
						<text
							x={M.left - 6}
							y={y(g) + 4}
							textAnchor="end"
							fontSize="10"
							fill="var(--muted-foreground)"
							className="tabular"
						>
							{g * 100}%
						</text>
					</g>
				))}
				<path d={band} fill="var(--brand)" fillOpacity={0.14} />
				<path
					d={median}
					fill="none"
					stroke="var(--primary)"
					strokeWidth={2.25}
					strokeDasharray="5 4"
					strokeLinecap="round"
				/>
				{nowX !== null && Math.abs(nowX - tx) > 2 && (
					<g>
						<line
							x1={nowX}
							x2={nowX}
							y1={M.top}
							y2={H - M.bottom}
							stroke="var(--foreground)"
							strokeOpacity={0.35}
							strokeWidth={1}
						/>
						<text
							x={(nowNearAt ? Math.max(nowX, tx) : nowX) + 3}
							y={nowY}
							fontSize="9.5"
							fill="var(--muted-foreground)"
						>
							Now
						</text>
					</g>
				)}
				<line
					x1={tx}
					x2={tx}
					y1={M.top}
					y2={H - M.bottom}
					stroke="var(--muted-foreground)"
					strokeWidth={1}
					strokeDasharray="2 3"
				/>
				<circle
					cx={tx}
					cy={ty}
					r={5.5}
					fill="var(--surface)"
					stroke="var(--primary)"
					strokeWidth={2.5}
				/>
				<text
					x={tx > W / 2 ? tx - 9 : tx + 9}
					y={ty - 10}
					textAnchor={tx > W / 2 ? "end" : "start"}
					fontSize="12"
					fontWeight={700}
					fill="var(--foreground)"
					className="tabular"
				>
					{formatPercent(forecast.median)}
				</text>
				{ticks.map((tick) => {
					const tickX = x(Date.parse(tick.iso));
					return (
						<text
							key={tick.iso}
							x={tickX}
							y={188}
							textAnchor={
								tick.iso === first && !tick.strong
									? "start"
									: tick.strong && tickX > 300
										? "end"
										: "middle"
							}
							fontSize="10"
							fill={
								tick.strong ? "var(--foreground)" : "var(--muted-foreground)"
							}
							fontWeight={tick.strong ? 700 : 400}
						>
							{formatTime(tick.iso)}
						</text>
					);
				})}
			</svg>
			<figcaption className="text-caption text-muted-foreground mt-1 flex flex-wrap gap-x-4 gap-y-1">
				<span className="inline-flex items-center gap-1.5">
					<svg width="18" height="4" aria-hidden>
						<line
							x1="0"
							x2="18"
							y1="2"
							y2="2"
							stroke="var(--primary)"
							strokeWidth="2"
							strokeDasharray="4 3"
						/>
					</svg>
					Estimate (median)
				</span>
				<span className="inline-flex items-center gap-1.5">
					<span className="bg-brand/15 h-2.5 w-4 rounded-sm" aria-hidden />
					Likely range
				</span>
			</figcaption>
		</figure>
	);
}
