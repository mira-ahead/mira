import { buttonVariants } from "@mira/ui/components/button";
import { PlusIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";

import { ProfileButton } from "@/components/shell/profile-button";
import { SkyHero } from "@/components/shell/sky-hero";
import { greeting } from "./greeting";

export function JourneysScreen() {
	return (
		<div className="min-h-0 flex-1 overflow-y-auto">
			<SkyHero
				title={greeting(new Date())}
				trailing={<ProfileButton />}
				className="min-h-[248px]"
			/>
			<div className="relative -mt-6 px-4 pb-6">
				<section className="ui-raised rounded-panel px-5 py-5 text-center">
					<h2 className="text-[1.1875rem] font-semibold">No journeys yet</h2>
					<p className="text-caption text-muted-foreground mt-1">
						Mira watches the elevators on your saved journeys.
					</p>
				</section>
				<div className="mt-3 grid grid-cols-2 gap-2">
					<Link to="/plan" className={buttonVariants({ variant: "default" })}>
						<PlusIcon aria-hidden className="mr-1.5 size-5" />
						Plan a journey
					</Link>
					<Link to="/ask" className={buttonVariants({ variant: "outline" })}>
						Ask Mira to plan
					</Link>
				</div>
			</div>
		</div>
	);
}
