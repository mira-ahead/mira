export type SearchState =
	| "idle"
	| "typing"
	| "loading"
	| "error"
	| "empty"
	| "results";

export const MIN_QUERY_LENGTH = 2;

export const searchStateOf = ({
	q,
	typed,
	isFetching,
	isError,
	count,
}: {
	q: string;
	typed: string;
	isFetching: boolean;
	isError: boolean;
	count: number;
}): SearchState => {
	if (q.length < MIN_QUERY_LENGTH) return "idle";
	if (q !== typed) return "typing";
	if (isFetching) return "loading";
	if (isError) return "error";
	return count === 0 ? "empty" : "results";
};

export const announcementOf = (
	state: SearchState,
	q: string,
	count: number,
): string => {
	if (state === "loading") return "Searching places…";
	if (state === "empty") return `No places match “${q}”.`;
	if (state === "results")
		return `${count} ${count === 1 ? "place" : "places"} found.`;
	return "";
};
