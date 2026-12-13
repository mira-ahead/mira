import { formatTime } from "../forecast/format";
import {
	arrivalOverrun,
	type ElevatorCheck,
	type WatchResult,
} from "./alert-rule";
import { checkEvidence } from "./comparison";

export function liftName(check: ElevatorCheck) {
	return check.elevator?.stationName
		? `${check.elevator.stationName} elevator`
		: `Elevator ${check.elevatorId}`;
}

export function statusMessage(data: WatchResult, risk = data.watch?.risk) {
	if (data.verification === "elevator-free") return "No elevator needed";
	if (risk) {
		const { report, forecast } = checkEvidence(risk, data.checkedAt);
		const place = liftName(risk);
		const time = formatTime(risk.at);
		if (risk.elevator?.state === "out_of_service")
			return `${place} reported out of service${report === "fresh" ? "" : " (outdated report)"}. You reach it at ${time}.`;
		if (forecast !== "fresh")
			return `Outdated forecast for ${place} at ${time}. Check again before leaving.`;
		return risk.label === "unavailable"
			? `${place} is forecast to be out of service at ${time}.`
			: `Availability of ${place} is uncertain at ${time}.`;
	}
	if (!data.checks.length) return "Mira can't verify which elevators you need.";
	const missing = data.checks.find((c) => {
		const evidence = checkEvidence(c, data.checkedAt);
		return (
			evidence.report !== "fresh" ||
			c.elevator?.state !== "working" ||
			evidence.forecast === "stale" ||
			(c.label && evidence.forecast !== "fresh")
		);
	});
	if (missing)
		return `Missing or outdated data for ${liftName(missing)} at ${formatTime(missing.at)}.`;
	const gap = data.checks.find((c) => !c.label);
	if (gap)
		return `${liftName(gap)} reported working. No forecast for ${formatTime(gap.at)}.`;
	return data.checks.length === 1
		? "The elevator is likely to work when you reach it."
		: `All ${data.checks.length} elevators are likely to work when you reach them.`;
}

export function arrivalWarning(arriveAt: string, arriveBy?: string) {
	const delay = arrivalOverrun(arriveAt, arriveBy);
	if (!arriveBy || !delay) return null;
	return `Arrives ${Math.ceil(delay / 60000)} min after your requested arrival time of ${formatTime(arriveBy)}.`;
}
