import { Button } from "@mira/ui/components/button";
import {
	ArrowRightIcon,
	CaretRightIcon,
	MapPinIcon,
	RecordIcon,
} from "@phosphor-icons/react";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ProfileButton } from "@/components/shell/profile-button";
import { SkyHero } from "@/components/shell/sky-hero";
import {
	type PlaceChoice,
	PlaceSearch,
} from "@/features/plan/components/place-search";
import { ExampleJourney } from "./example-journey";

type Field = "from" | "to";

export function FirstJourney() {
	const navigate = useNavigate();
	const [from, setFrom] = useState<PlaceChoice | null>(null);
	const [to, setTo] = useState<PlaceChoice | null>(null);
	const [editing, setEditing] = useState<Field | null>(null);
	const fromButton = useRef<HTMLButtonElement>(null);
	const toButton = useRef<HTMLButtonElement>(null);
	const lastField = useRef<Field | null>(null);

	useEffect(() => {
		if (editing || !lastField.current) return;
		(lastField.current === "from" ? fromButton : toButton).current?.focus();
	}, [editing]);

	if (editing) {
		return (
			<div className="min-h-0 flex-1 overflow-y-auto">
				<PlaceSearch
					field={editing}
					onPick={(place) => {
						(editing === "from" ? setFrom : setTo)(place);
						setEditing(null);
					}}
					onClose={() => setEditing(null)}
				/>
			</div>
		);
	}

	const samePlace = from && to && from.id === to.id;

	return (
		<div className="min-h-0 flex-1 overflow-y-auto">
			<SkyHero
				title="Where are you heading?"
				trailing={<ProfileButton />}
				compact
			/>
			<div className="relative -mt-2 space-y-3 px-4 pb-6">
				<section
					aria-label="Plan a journey"
					className="ui-raised rounded-panel space-y-3 p-4"
				>
					<div className="divide-border/70 divide-y">
						{(
							[
								[
									"from",
									"From",
									from,
									"Choose a starting point",
									fromButton,
									RecordIcon,
								],
								["to", "To", to, "Choose a destination", toButton, MapPinIcon],
							] as const
						).map(([field, label, place, placeholder, ref, Icon]) => (
							<button
								key={field}
								ref={ref}
								type="button"
								className="hover:bg-surface flex min-h-14 w-full items-center gap-3 rounded-xl px-2 py-2 text-left"
								onClick={() => {
									lastField.current = field;
									setEditing(field);
								}}
							>
								<Icon aria-hidden className="text-brand size-5 shrink-0" />
								<span className="min-w-0 flex-1">
									<span className="text-caption text-muted-foreground block">
										{label}
									</span>
									<span className="block font-semibold break-words">
										{place?.name ?? placeholder}
									</span>
								</span>
								<CaretRightIcon
									aria-hidden
									className="text-muted-foreground size-4 shrink-0"
								/>
							</button>
						))}
					</div>
					{samePlace && (
						<p role="status" className="text-caption text-danger px-2">
							Choose a different destination.
						</p>
					)}
					<Button
						type="button"
						size="lg"
						className="w-full"
						disabled={!from || !to || Boolean(samePlace)}
						onClick={() => {
							if (!from || !to || from.id === to.id) return;
							void navigate({
								to: "/plan",
								search: {
									from: from.id,
									fromName: from.name,
									to: to.id,
									toName: to.name,
								},
							});
						}}
					>
						Choose a time
						<ArrowRightIcon aria-hidden />
					</Button>
				</section>
				<ExampleJourney />
			</div>
		</div>
	);
}
