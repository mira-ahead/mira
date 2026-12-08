import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Run as a device outside Paris, so the tests catch device-timezone leaks.
export default defineConfig({
	resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
	test: { env: { TZ: "Europe/London" } },
});
