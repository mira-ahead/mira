import { createFileRoute, redirect } from "@tanstack/react-router";
import { heroImage } from "@/features/landing/hero-image";
import { LandingPage } from "@/features/landing/landing-page";

export const Route = createFileRoute("/")({
	beforeLoad: () => {
		// Older installations still launch at the original manifest URL.
		if (window.matchMedia("(display-mode: standalone)").matches)
			throw redirect({ to: "/journeys", replace: true });
	},
	head: () => ({
		meta: [{ title: "Mira — Step-free journeys across Paris" }],
		links: [
			{
				rel: "preload",
				as: "font",
				type: "font/woff2",
				href: "/landing/fonts/jakarta.woff2",
				crossOrigin: "anonymous",
			},
			{
				rel: "preload",
				as: "image",
				media: "(width > 900px)",
				href: heroImage.src,
				imageSrcSet: heroImage.srcSet,
				imageSizes: heroImage.sizes,
			},
			{
				rel: "preload",
				as: "image",
				media: "(max-width: 900px)",
				href: "/landing/hero/mobile.webp",
			},
		],
	}),
	component: LandingPage,
});
