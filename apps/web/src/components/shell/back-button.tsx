import { cn } from "@mira/ui/lib/utils";
import { CaretLeftIcon } from "@phosphor-icons/react";
import { useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";

export function BackButton({
	to,
	label = "Back",
	className,
}: {
	to: "/journeys" | "/explore" | "/ask" | "/plan";
	label?: string;
	className?: string;
}) {
	const router = useRouter();
	const navigate = useNavigate();
	const canGoBack = useCanGoBack();

	return (
		<button
			type="button"
			aria-label={label}
			onClick={() => (canGoBack ? router.history.back() : navigate({ to }))}
			className={cn(
				"pressable ui-raised text-foreground hover:bg-secondary flex size-11 shrink-0 items-center justify-center rounded-full",
				className,
			)}
		>
			<CaretLeftIcon aria-hidden className="size-5" />
		</button>
	);
}
