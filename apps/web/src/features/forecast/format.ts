const PARIS = { timeZone: "Europe/Paris" } as const;

const timeFormat = new Intl.DateTimeFormat("en-US", {
	...PARIS,
	hour: "numeric",
	minute: "2-digit",
});
const dayFormat = new Intl.DateTimeFormat("en-GB", {
	...PARIS,
	weekday: "short",
	day: "numeric",
	month: "short",
});
const dayParts = new Intl.DateTimeFormat("en-GB", {
	...PARIS,
	year: "numeric",
	month: "numeric",
	day: "numeric",
});
const hourFormat = new Intl.DateTimeFormat("en-GB", {
	...PARIS,
	hour: "numeric",
	hourCycle: "h23",
});

export const formatTime = (iso: string) => timeFormat.format(new Date(iso));
export const formatDay = (iso: string) => dayFormat.format(new Date(iso));
export const parisHour = (iso: string) =>
	Number(hourFormat.format(new Date(iso)));
// The Paris calendar day of a date, as UTC midnight, so days subtract exactly.
function parisDay(date: Date) {
	const parts = dayParts.formatToParts(date);
	const part = (type: Intl.DateTimeFormatPartTypes) =>
		Number(parts.find((p) => p.type === type)?.value);
	return Date.UTC(part("year"), part("month") - 1, part("day"));
}

// 0 today, -1 yesterday, 1 tomorrow, in Paris. Computed on each call so it never goes stale at midnight.
export const daysFromToday = (iso: string) =>
	(parisDay(new Date(iso)) - parisDay(new Date())) / 86_400_000;
export const formatPercent = (value: number) => `${Math.round(value * 100)}%`;
