import { cn } from "@mira/ui/lib/utils";

/** "You are here" dot, shared by the map marker and the legend. */
export function UserLocationDot({ className }: { className?: string }) {
	return (
		<span
			aria-hidden
			className={cn(
				"border-surface bg-action shadow-float ring-action/25 block size-4 rounded-full border-2 ring-4",
				className,
			)}
		/>
	);
}
