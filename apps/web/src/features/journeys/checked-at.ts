import { daysFromToday, formatDay, formatTime } from "../forecast/format";

export function checkedAtLabel(iso: string, failed: boolean) {
	const days = daysFromToday(iso);
	const day =
		days === 0 ? "" : days === -1 ? "yesterday " : `${formatDay(iso)} `;
	const lead = failed ? "Last successful check" : "Last checked";
	return `${lead} ${day}at ${formatTime(iso)}`;
}
