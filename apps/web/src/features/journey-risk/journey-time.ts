const HOUR_MS = 60 * 60 * 1000;
const MAX_HOURS_AHEAD = 24;

const pad = (value: number) => String(value).padStart(2, "0");

export const toInputValue = (date: Date): string =>
	`${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;

export const earliestChoice = (now: Date): Date =>
	new Date(Math.floor(now.getTime() / HOUR_MS) * HOUR_MS + HOUR_MS);

export const latestChoice = (now: Date): Date =>
	new Date(now.getTime() + MAX_HOURS_AHEAD * HOUR_MS);

export const clampChoice = (date: Date, now: Date): Date => {
	const earliest = earliestChoice(now);
	const latest = latestChoice(now);
	if (date < earliest) return earliest;
	return date > latest ? latest : date;
};
