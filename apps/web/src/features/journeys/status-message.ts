import type { WatchResult } from "./alert-rule";

export function statusMessage(data: WatchResult) {
	if (data.watch) {
		return "At-risk elevators on your route, kept as you decided. No change needed unless one gets worse.";
	}
	if (data.verification === "elevator-free") {
		return "No elevator needed: this route has no elevator step.";
	}
	if (data.verification === "unverified") {
		return "Mira can't verify the elevators on this route yet. Don't assume it's clear: check before you leave.";
	}
	return "No change needed: your elevators look fine for when you reach them.";
}
