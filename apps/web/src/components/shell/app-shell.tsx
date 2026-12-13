import { Outlet, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";

import { TabBar } from "./tabs";

export function AppShell() {
	const path = useRouterState({ select: (state) => state.location.pathname });
	useEffect(() => {
		if (path && document.activeElement === document.body)
			document.getElementById("main")?.focus({ preventScroll: true });
	}, [path]);
	return (
		<div className="flex h-dvh justify-center overflow-hidden bg-[linear-gradient(160deg,#f6854f_0%,#f9a274_38%,#fccfb0_72%,#f9f4ec_100%)]">
			<a
				href="#main"
				className="focus:bg-surface focus:shadow-float sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:px-4 focus:py-2 focus:font-semibold"
			>
				Skip to content
			</a>
			<div className="bg-background flex h-dvh w-full max-w-[430px] flex-col overflow-hidden pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
				<main
					id="main"
					tabIndex={-1}
					className="flex min-h-0 flex-1 flex-col outline-none"
				>
					<Outlet />
				</main>
				<TabBar />
			</div>
		</div>
	);
}
