import { cn } from "@mira/ui/lib/utils";
import { ArrowUpIcon, StopIcon } from "@phosphor-icons/react";
import {
	type FormEvent,
	type KeyboardEvent,
	type ReactNode,
	useState,
} from "react";

export function ChatComposer({
	isBusy,
	placeholder,
	onSend,
	onStop,
	attachment,
	initialValue = "",
}: {
	isBusy: boolean;
	placeholder: string;
	onSend: (text: string) => void;
	onStop: () => void;
	attachment?: ReactNode;
	initialValue?: string;
}) {
	const [input, setInput] = useState(initialValue);
	const text = input.trim();

	const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (!text || isBusy) return;
		onSend(text);
		setInput("");
	};

	const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		if (event.key === "Escape" && isBusy) {
			event.preventDefault();
			onStop();
		}
	};

	return (
		<form onSubmit={handleSubmit} className="w-full">
			{attachment}
			<div className="border-border focus-within:border-primary flex h-[58px] items-center gap-2 rounded-full border bg-white pr-1.5 pl-5 shadow-[0_1px_2px_rgb(90_60_30/0.05)] transition-[border-color,box-shadow] focus-within:shadow-[0_0_0_3px_rgb(255_102_0/0.15)]">
				<label htmlFor="ask-mira-input" className="sr-only">
					Message Mira
				</label>
				<input
					id="ask-mira-input"
					value={input}
					onChange={(event) => setInput(event.target.value)}
					onKeyDown={handleKeyDown}
					placeholder={placeholder}
					autoComplete="off"
					enterKeyHint="send"
					className="placeholder:text-muted-foreground h-full min-w-0 flex-1 bg-transparent text-[1rem] outline-none"
				/>
				{isBusy ? (
					<button
						type="button"
						onClick={onStop}
						aria-label="Stop generating"
						className="pressable bg-secondary text-muted-foreground flex size-11 items-center justify-center rounded-full"
					>
						<StopIcon weight="fill" className="size-4" />
					</button>
				) : (
					<button
						type="submit"
						disabled={!text}
						aria-label="Send"
						className={cn(
							"pressable flex size-11 items-center justify-center rounded-full transition-colors",
							text ? "btn-primary" : "bg-secondary text-muted-foreground",
						)}
					>
						<ArrowUpIcon weight="bold" className="size-5" />
					</button>
				)}
			</div>
		</form>
	);
}
