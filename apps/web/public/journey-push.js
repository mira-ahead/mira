// Imported by the generated Workbox worker. Store history on this device only.
const inboxName = "mira-notifications-v1";
async function updateWindows() {
	for (const client of await self.clients.matchAll({
		type: "window",
		includeUncontrolled: true,
	}))
		client.postMessage("mira-inbox");
}
async function receiveNotice(notice) {
	const cache = await caches.open(inboxName);
	const key = `/inbox/${encodeURIComponent(notice.id)}`;
	const active = await cache.match(`/monitor/${notice.journeyId}`);
	if (
		!active ||
		(await active.text()) !== notice.routeId ||
		notice.end <= Date.now() ||
		Date.now() - Date.parse(notice.reportedAt) > 86400000 ||
		(await cache.match(key))
	)
		return;
	const item = { ...notice, received: Date.now(), read: false };
	await cache.put(key, Response.json(item));
	const entries = (await cache.keys()).filter((r) =>
		new URL(r.url).pathname.startsWith("/inbox/"),
	);
	await Promise.all(entries.slice(0, -50).map((r) => cache.delete(r)));
	const time = new Date(notice.reportedAt).toLocaleString("en-GB", {
		timeZone: "Europe/Paris",
		day: "numeric",
		month: "short",
		hour: "2-digit",
		minute: "2-digit",
	});
	const status = notice.down ? "out of service" : "back in service";
	const diff = notice.alternative?.minutes;
	const impact =
		diff === undefined
			? ""
			: diff === 0
				? " Alternative takes the same time."
				: " Alternative takes " +
					Math.abs(diff) +
					" min " +
					(diff > 0 ? "longer." : "less.");
	await Promise.all([
		updateWindows(),
		self.registration.showNotification(`Journey to ${notice.destination}`, {
			body:
				notice.station +
				" elevator reported " +
				status +
				" (" +
				time +
				" Paris)." +
				impact,
			tag: notice.id,
			data: key,
		}),
	]);
}
self.addEventListener("push", (event) => {
	if (!event.data) return;
	const notice = event.data.json();
	// Concurrent retries must not both pass the cache check.
	event.waitUntil(
		self.navigator.locks
			? self.navigator.locks.request("mira-inbox", () => receiveNotice(notice))
			: receiveNotice(notice),
	);
});
self.addEventListener("notificationclick", (event) => {
	event.notification.close();
	event.waitUntil(
		(async () => {
			const key = event.notification.data;
			const cache = await caches.open(inboxName);
			const item = await (await cache.match(key))?.json();
			if (item) await cache.put(key, Response.json({ ...item, read: true }));
			await updateWindows();
			const url = new URL("/journeys", self.location.origin);
			if (item) url.hash = `notice=${encodeURIComponent(item.id)}`;
			await self.clients.openWindow(url.href);
		})(),
	);
});
