// Which saved journeys came from switching to a recommended route, and from what.
// Kept apart from the saved journey so Ask Mira never has to write to it.
const KEY = "mira.switched-routes";

type Switched = Record<string, string>;

function read(): Switched {
	try {
		const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
			return {};
		}
		return Object.fromEntries(
			Object.entries(parsed).filter(
				(entry): entry is [string, string] => typeof entry[1] === "string",
			),
		);
	} catch {
		return {};
	}
}

export function recordSwitch(journeyId: string, previousLabel: string) {
	try {
		localStorage.setItem(
			KEY,
			JSON.stringify({ ...read(), [journeyId]: previousLabel }),
		);
	} catch {}
}

export function forgetSwitch(journeyId: string) {
	const switched = read();
	if (!(journeyId in switched)) return;
	delete switched[journeyId];
	try {
		localStorage.setItem(KEY, JSON.stringify(switched));
	} catch {}
}

export function previousRouteLabel(journeyId: string): string | undefined {
	return read()[journeyId];
}

export function clearSwitchedRoutes() {
	try {
		localStorage.removeItem(KEY);
	} catch {}
}
