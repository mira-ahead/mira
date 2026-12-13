# Journey alerts

## Configure and deploy

Generate one P-256 VAPID key pair per environment in a private terminal with `pnpm dlx web-push generate-vapid-keys`. Keep the same pair between releases. Set these values in the server’s ignored local `.env` and in Cloudflare Workers Builds.

| Variable | Value |
| --- | --- |
| `VAPID_PUBLIC_KEY` | Uncompressed public key in base64url. The browser receives this key. |
| `VAPID_PRIVATE_KEY` | Private scalar in base64url. Store as a build secret. |
| `VAPID_SUBJECT` | Monitored contact URI such as `mailto:ops@example.org`. |

Never put the private key in Vite configuration, client code or logs. With incomplete configuration the API declines new registrations and manual checks remain available. Existing subscriptions depend on the original key pair.

1. Install with `pnpm install --frozen-lockfile`. Run `pnpm env:generate` if changing the schema.
2. Check the existing ClickHouse elevator views and IDFM ingest. PRIM and the forecast job supply evidence for alternatives. Use separate credentials and data for staging.
3. Run `pnpm build` and check for the `ALERTS` binding in the Wrangler dry run. Deploy from the root with `pnpm run deploy` or use the existing Workers Builds pipeline. Wrangler applies the `alerts-v1` SQLite Durable Object migration. Keep the existing ingestion cron. No additional queue or database setup is needed.
4. Serve the app, API and service worker together over HTTPS. Verify that `GET /api/alerts` returns the public key and that the generated worker imports `/journey-push.js`. Apply an edge rate limit to anonymous registration traffic as appropriate for the deployment. Keep request bodies, authorization headers and push endpoints out of logs.

## What runs in the background

Each installation generates a random bearer capability kept on the device. Only that capability selects its Durable Object. One subscription serves up to 20 monitored journeys, each with at most 20 verified elevator IDs and arrival within 31 days. The Worker retains the subscription, journey and route IDs, station IDs, destination label, schedule, duration, required elevator IDs and last observed states. The full itinerary stays in the browser.

Alarms check ClickHouse every ten minutes from six hours before departure through arrival. IDFM ingestion is scheduled at 09:35, 14:35 and 20:35 Paris time. The report time refers to the fetched snapshot. Changes between snapshots can be missed. Reports older than 24 hours, future timestamps and unknown states cannot trigger recovery. Forecasts inform route comparison only. An already reported outage can trigger the first alert when monitoring starts.

A failed send is retried against the latest evidence after two minutes. HTTP 404 and 410 retire the device. Accepted pushes expire within 15 minutes or at arrival, whichever comes first. Delivery is best effort. A stable event ID and a local inbox suppress duplicate deliveries. The browser keeps up to 50 entries in Cache Storage. Opening an entry rechecks the saved route and retrieves current evidence.

Opt-out removes the local delivery marker and cancels the server watch. Offline cancellations retry when Mira reconnects or reopens. Deleting a journey uses the same path. Switching to a route with verified elevators updates the watch using the existing subscription. Clearing browser data outside Mira loses the capability, so unreachable server records expire at arrival.

## Device verification

Use an isolated staging deployment with a controlled elevator feed and a supported device. On iOS, add Mira to the Home Screen from Safari and open the installed app.

1. Save a journey leaving within six hours with a verified elevator. Confirm there is no permission request until opting in. Check that the enabled state survives reload and appears on journey details.
2. Close Mira. Publish a newer outage snapshot for the required elevator. Verify one system notification with the station, destination and report time. Repeat the outage with a newer timestamp and verify silence.
3. Open the alert. Verify that the entry is read and that a quoted alternative opens comparison with the same route and departure. If the route is no longer available, verify the explanation.
4. Close Mira again. Verify silence for missing or stale data, then publish a fresh working report and verify one recovery.
5. Turn off alerts, delete a journey, revoke permission and let a journey expire in separate runs. Verify cancellation, absence of later alerts and graceful handling of old entries.
