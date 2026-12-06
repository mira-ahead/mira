import { useQuery } from "@tanstack/react-query";

import { elevatorsQueryOptions } from "@/features/elevators/api/get-elevators";

import { LineBadge } from "./line-badge";

/** The line a route step names by its code, once the elevators (and their lines) are loaded. */
export function useLine(code: string | undefined) {
	const { data } = useQuery(elevatorsQueryOptions);
	if (!code) return undefined;
	for (const elevator of data?.elevators ?? []) {
		const line = elevator.lines.find((candidate) => candidate.code === code);
		if (line) return line;
	}
	return undefined;
}

/** Badge for a line code taken from a route step, in the line's own color when known. */
export function RideBadge({
	code,
	size = "sm",
}: {
	code: string;
	size?: "sm" | "md";
}) {
	const line = useLine(code);
	return line ? (
		<LineBadge line={line} withMode size={size} />
	) : (
		<span
			role="img"
			aria-label={`Line ${code}`}
			className="bg-secondary inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-[6px] px-1 text-[13px] font-bold"
		>
			{code}
		</span>
	);
}
