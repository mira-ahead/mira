import { useQuery } from "@tanstack/react-query";

import { elevatorsQueryOptions } from "@/features/elevators/api/get-elevators";

import { LineBadge } from "./line-badge";

/** Badge for a line code taken from a route step, in the line's own color when known. */
export function RideBadge({ code }: { code: string }) {
	const { data } = useQuery(elevatorsQueryOptions);
	const line = data?.elevators
		.flatMap((elevator) => elevator.lines)
		.find((candidate) => candidate.code === code);
	return line ? (
		<LineBadge line={line} />
	) : (
		<span
			role="img"
			aria-label={`Line ${code}`}
			className="bg-secondary inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-[6px] px-1 text-[11px] font-bold"
		>
			{code}
		</span>
	);
}
