// Journeys run in Île-de-France, so times are Paris wall-clock times
// whatever the device's own timezone is.
const TZ = "Europe/Paris";

const wallClock = new Intl.DateTimeFormat("en-CA", {
	timeZone: TZ,
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
	hour: "2-digit",
	minute: "2-digit",
	hourCycle: "h23",
});

const offsetName = new Intl.DateTimeFormat("en-US", {
	timeZone: TZ,
	timeZoneName: "longOffset",
});

/** Paris offset from UTC at an instant, in ms ("GMT+02:00" → 7_200_000). */
const offsetAt = (instant: number) => {
	const name =
		offsetName.formatToParts(instant).find((p) => p.type === "timeZoneName")
			?.value ?? "";
	const [, sign, hours, minutes] = name.match(/([+-])(\d\d):(\d\d)/) ?? [];
	const ms = (Number(hours ?? 0) * 60 + Number(minutes ?? 0)) * 60_000;
	return sign === "-" ? -ms : ms;
};

/** Paris date ("YYYY-MM-DD") and time ("HH:mm") at an instant. */
export const parisNow = (now = new Date()) => {
	const part = (type: string) =>
		wallClock.formatToParts(now).find((p) => p.type === type)?.value;
	return {
		date: `${part("year")}-${part("month")}-${part("day")}`,
		time: `${part("hour")}:${part("minute")}`,
	};
};

/** The calendar day after a "YYYY-MM-DD" date. */
export const nextDay = (date: string) =>
	new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000)
		.toISOString()
		.slice(0, 10);

/** "HH:mm" on a 24-hour clock. */
export const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
/** "YYYY-MM-DD". */
export const DATE = /^\d{4}-\d\d-\d\d$/;

/** The instant a Paris date and time stand for, or null when they are not valid. */
export const parisInstant = (date: string, time: string) => {
	if (!DATE.test(date) || !TIME.test(time)) return null;
	const wall = Date.parse(`${date}T${time}:00Z`);
	if (Number.isNaN(wall)) return null;
	// The offset can only change once around a given day: try the offset from
	// half a day before and after, and keep the ones that read back as `wall`.
	const before = offsetAt(wall - 43_200_000);
	const after = offsetAt(wall + 43_200_000);
	const fits = [wall - before, wall - after].filter(
		(t) => offsetAt(t) === wall - t,
	);
	// Autumn fold (02:30 happens twice): take the first one.
	if (fits.length) return new Date(Math.min(...fits));
	// Spring gap (02:30 does not exist): move forward by the skipped hour, so
	// 02:30 reads as 03:30, like the clocks did.
	return new Date(wall - before);
};

/** A plan date from the URL, kept only when it is today or tomorrow in Paris. */
export const planDate = (date: string | undefined, today: string) =>
	date === nextDay(today) ? date : today;
