import type { ElevatorState } from "@/features/elevators/constants";

// Ported from the prototype: filled = reported, dashed ring = no recent report.
// Shape carries the meaning, never color alone.
export function StatusGlyph({
	state,
	size = 18,
}: {
	state: ElevatorState;
	size?: number;
}) {
	return (
		<svg
			viewBox="0 0 20 20"
			width={size}
			height={size}
			className="shrink-0"
			aria-hidden
		>
			{state === "working" && (
				<>
					<circle cx="10" cy="10" r="9" fill="var(--success)" />
					<path
						d="M6 10.4l2.6 2.5L14 7.6"
						fill="none"
						stroke="#fff"
						strokeWidth="2"
						strokeLinecap="round"
						strokeLinejoin="round"
					/>
				</>
			)}
			{state === "out_of_service" && (
				<>
					<circle cx="10" cy="10" r="9" fill="var(--danger)" />
					<path
						d="M7 7l6 6M13 7l-6 6"
						stroke="#fff"
						strokeWidth="2"
						strokeLinecap="round"
					/>
				</>
			)}
			{state === "no_recent_data" && (
				<>
					<circle
						cx="10"
						cy="10"
						r="8"
						fill="var(--surface)"
						stroke="var(--unknown)"
						strokeWidth="1.75"
						strokeDasharray="2.6 2.2"
					/>
					<text
						x="10"
						y="13.6"
						textAnchor="middle"
						fontSize="10"
						fontWeight="700"
						fill="var(--unknown)"
					>
						?
					</text>
				</>
			)}
		</svg>
	);
}
