import { cn } from "@mira/ui/lib/utils";
import { UserIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";

export function ProfileButton({ className }: { className?: string }) {
	return (
		<Link
			to="/profile"
			aria-label="Profile and settings"
			className={cn(
				"pressable ui-raised text-muted-foreground hover:text-foreground flex size-11 items-center justify-center rounded-full",
				className,
			)}
		>
			<UserIcon aria-hidden className="size-5" />
		</Link>
	);
}
