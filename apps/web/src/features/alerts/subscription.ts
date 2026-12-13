/** An error whose message is safe and useful to show to the rider. */
export class AlertsUnavailable extends Error {}

export function limitation() {
	if (!navigator.onLine) return "You’re offline. Reconnect to set up alerts.";
	if (
		/iPhone|iPad|iPod/.test(navigator.userAgent) ||
		(navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
	) {
		if (!matchMedia("(display-mode: standalone)").matches)
			return "In Safari, tap Share → Add to Home Screen, then open Mira from there.";
	}
	if (
		!("serviceWorker" in navigator) ||
		!("PushManager" in window) ||
		!("Notification" in window) ||
		!("caches" in window)
	)
		return "This browser can’t receive alerts. Check your journey here before leaving.";
	if (Notification.permission === "denied")
		return "Notifications are blocked. Allow them in your browser or device settings, then try again.";
	return null;
}
export async function subscribe() {
	const reason = limitation();
	if (reason) throw new AlertsUnavailable(reason);
	if (Notification.permission === "default") {
		const result = await Notification.requestPermission();
		if (result !== "granted")
			throw new AlertsUnavailable(
				limitation() ?? "Permission wasn’t granted. You can still check here.",
			);
	}
	const response = await fetch("/api/alerts", {
		cache: "no-store",
		signal: AbortSignal.timeout(10000),
	});
	if (!response.ok) throw new Error();
	const { key } = await response.json();
	if (!key) throw new Error();
	const registration = await Promise.race([
		navigator.serviceWorker.ready,
		new Promise<never>((_, reject) => setTimeout(reject, 10000)),
	]);
	const manager = registration.pushManager;
	try {
		return (
			(await manager.getSubscription()) ??
			(await manager.subscribe({
				userVisibleOnly: true,
				applicationServerKey: key,
			}))
		);
	} catch (error) {
		// Usually the browser can't reach its push service (offline, blocked, or disabled in settings).
		console.warn("Push registration failed:", error);
		throw new AlertsUnavailable(
			"Your browser couldn’t register for push notifications. Check that it’s online and that push services are enabled, then try again.",
		);
	}
}
