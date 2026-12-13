import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import { varlockVitePlugin } from "@varlock/vite-integration";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

// biome-ignore lint/style/noProcessEnv: the dev script exports SERVER_PORT from varlock, vite.config runs before the plugin.
const { SERVER_PORT = "3000" } = process.env;

export default defineConfig({
	server: {
		port: 5173,
		proxy: {
			"/api": `http://localhost:${SERVER_PORT}`,
		},
	},
	resolve: {
		tsconfigPaths: true,
	},
	plugins: [
		varlockVitePlugin({ ssrInjectMode: "auto-load" }),
		tailwindcss(),
		tanstackRouter({
			target: "react",
			autoCodeSplitting: true,
		}),
		react(),
		VitePWA({
			registerType: "autoUpdate",
			workbox: {
				importScripts: ["/journey-push.js"],
				globPatterns: ["**/*.{js,mjs,css,html,png,svg,ico}"],
			},
			manifest: {
				id: "/",
				start_url: "/journeys",
				scope: "/",
				name: "mira",
				short_name: "mira",
				description: "mira - PWA Application",
				theme_color: "#0c0c0c",
			},
			pwaAssets: { disabled: false, config: true },
			devOptions: { enabled: true },
		}),
	],
});
