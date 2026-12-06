export const DISMISSED_KEY = "mira.dismissed-alerts";

export function clearDismissedAlerts() {
	try {
		localStorage.removeItem(DISMISSED_KEY);
	} catch {}
}
