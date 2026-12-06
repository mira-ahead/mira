import { hc } from "hono/client";
import type { AppType } from "server";

// `$url()` builds a URL object, which needs an absolute base: the API lives on the same origin under /api.
const origin = globalThis.location?.origin ?? "http://localhost";

export const api = hc<AppType>(`${origin}/api`);
