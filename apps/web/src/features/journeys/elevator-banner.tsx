import { ArrowRightIcon } from "@phosphor-icons/react";
import { StationLookup } from "@/features/explore/station-lookup";
import { useJourneySheet } from "./use-journey-sheet";
export function ElevatorBanner() {
	const { editing, openSheet, closeSheet, dialogProps, key } =
		useJourneySheet<"station">();
	return (
		<>
			<div className="mt-auto pt-4 pb-3">
				<button
					type="button"
					aria-haspopup="dialog"
					onClick={(event) => {
						event.currentTarget.focus();
						openSheet("station");
					}}
					className="group rounded-panel mx-4 flex w-[calc(100%-2rem)] flex-col overflow-hidden bg-[linear-gradient(180deg,#ffead6,#ffce9d)] text-left text-[#442635] [@media(max-height:700px)]:flex-row [@media(max-height:700px)]:items-center"
				>
					<span className="flex items-center justify-between gap-2 px-4 pt-4 [@media(max-height:700px)]:py-3 [@media(max-height:700px)]:pr-1">
						<span>
							<span className="font-display block text-lg leading-tight">
								Check station elevators
							</span>
							<span className="text-caption mt-1 block">
								Look up a station’s elevator status
							</span>
						</span>
						<span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/80 group-hover:bg-white [@media(max-height:700px)]:hidden">
							<ArrowRightIcon aria-hidden className="size-5" />
						</span>
					</span>
					<img
						src="/paris-metro.svg"
						alt=""
						className="block w-full [@media(max-height:700px)]:h-24 [@media(max-height:700px)]:w-1/3 [@media(max-height:700px)]:mask-l-from-80% [@media(max-height:700px)]:object-cover [@media(max-height:700px)]:object-left"
						width="360"
						height="144"
					/>
				</button>
			</div>
			{editing && (
				<dialog key={key} {...dialogProps} aria-label="Check station elevators">
					<StationLookup onClose={closeSheet} />
				</dialog>
			)}
		</>
	);
}
