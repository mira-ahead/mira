import { defineConfig } from "vitest/config";

// Run as a device outside Paris, so the tests catch device-timezone leaks.
export default defineConfig({ test: { env: { TZ: "Europe/London" } } });
