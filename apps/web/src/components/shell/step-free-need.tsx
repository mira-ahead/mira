import { Switch } from "@mira/ui/components/switch";
import { useId } from "react";

export function StepFreeNeed() {
	const id = useId();
	return (
		<div className="ui-card rounded-panel flex min-h-[68px] items-center gap-4 px-4 py-3">
			<div id={id} className="min-w-0 flex-1">
				<span className="block font-semibold">Step-free access</span>
				<span className="text-caption text-muted-foreground block">
					Always on: routes with stairs are never offered
				</span>
			</div>
			<Switch checked readOnly aria-labelledby={id} />
		</div>
	);
}
