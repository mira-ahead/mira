import type { Elevator } from "@/features/elevators/api/get-elevators";

// Ported from the prototype: filled = reported, dashed ring = no recent report.
// Shape carries the meaning, never color alone.
export function StatusGlyph({
	state,
	size = 18,
}: {
	state: Elevator["state"];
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
						d="M6.2 10.3l2.5 2.4 5.1-5.2"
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
						d="M7.1 7.1l5.8 5.8M12.9 7.1l-5.8 5.8"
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
						y="14"
						textAnchor="middle"
						fontSize="11"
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
