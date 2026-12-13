import { Button } from "@mira/ui/components/button";
import {
	ArrowRightIcon,
	CaretRightIcon,
	WarningCircleIcon,
	XIcon,
} from "@phosphor-icons/react";
import { useRef, useState } from "react";

export function ExampleJourney() {
	const dialog = useRef<HTMLDialogElement>(null);
	const [comparing, setComparing] = useState(false);

	return (
		<>
			<button
				type="button"
				aria-haspopup="dialog"
				className="ui-card rounded-panel hover:bg-surface flex w-full items-center gap-3 px-4 py-3.5 text-left"
				onClick={() => dialog.current?.showModal()}
			>
				<span className="min-w-0 flex-1">
					<span className="block font-semibold">Try an example journey</span>
					<span className="text-caption text-muted-foreground block">
						Gare de Lyon → Saint-Lazare · Simulated demo
					</span>
				</span>
				<CaretRightIcon aria-hidden className="text-brand size-5 shrink-0" />
			</button>
			<dialog
				ref={dialog}
				aria-labelledby="example-journey-title"
				className="ui-raised rounded-panel m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-[396px] overflow-y-auto p-4 backdrop:bg-black/40 open:grid open:gap-3"
				onClose={() => setComparing(false)}
			>
				<header className="flex items-start gap-2">
					<div className="min-w-0 flex-1">
						<p className="text-caption text-brand font-semibold">
							Demo · Simulated data
						</p>
						<h2
							id="example-journey-title"
							className="font-display mt-1 text-[1.375rem] leading-7"
						>
							Gare de Lyon → Saint-Lazare
						</h2>
					</div>
					<form method="dialog">
						<Button
							type="submit"
							variant="ghost"
							size="icon"
							aria-label="Close demo"
						>
							<XIcon aria-hidden />
						</Button>
					</form>
				</header>
				<div className="ui-dusk rounded-2xl p-4">
					<div className="flex items-start gap-2">
						<WarningCircleIcon
							aria-hidden
							weight="fill"
							className="text-dusk-accent mt-0.5 size-5 shrink-0"
						/>
						<p className="font-semibold">
							Châtelet elevator reported out of service. You reach it at 9:08
							AM.
						</p>
					</div>
					<p className="text-caption text-dusk-muted mt-2">
						Bus 29 · Arrive 7 min later
					</p>
					<Button
						type="button"
						className="mt-3 w-full"
						aria-expanded={comparing}
						aria-controls="example-route-comparison"
						onClick={() => setComparing(!comparing)}
					>
						{comparing ? "Hide comparison" : "Compare routes"}
						<ArrowRightIcon aria-hidden />
					</Button>
				</div>
				<div
					id="example-route-comparison"
					hidden={!comparing}
					className="space-y-2"
				>
					<section className="ui-card rounded-2xl p-3">
						<h3 className="font-semibold">Alternative · Bus 29</h3>
						<p className="text-caption text-muted-foreground">
							Leave 9:02 AM · Arrive 9:31 AM
						</p>
						<p className="text-caption mt-1">Avoids the affected elevator.</p>
					</section>
					<section className="ui-card rounded-2xl p-3">
						<h3 className="font-semibold">
							Original plan · Metro 1 + Metro 14
						</h3>
						<p className="text-caption text-muted-foreground">
							Leave 9:00 AM · Arrive 9:24 AM
						</p>
					</section>
				</div>
			</dialog>
		</>
	);
}
