import {
	type MouseEvent,
	type SyntheticEvent,
	useLayoutEffect,
	useRef,
	useState,
} from "react";

// The backdrop and the dialog padding both target the dialog element.
function onBackdrop(event: MouseEvent<HTMLDialogElement>) {
	const node = event.currentTarget;
	if (event.target !== node) return false;
	const { left, right, top, bottom } = node.getBoundingClientRect();
	return (
		event.clientX < left ||
		event.clientX >= right ||
		event.clientY < top ||
		event.clientY >= bottom
	);
}

export function useJourneySheet<Field extends string>() {
	const [sheet, setSheet] = useState<{ field: Field; key: number } | null>(
		null,
	);
	const sheetKey = useRef(0);
	const editing = sheet?.field;
	const openSheet = (field: Field) =>
		setSheet({ field, key: ++sheetKey.current });

	const startedOutside = useRef(false);
	const dialog = useRef<HTMLDialogElement>(null);
	const closeSheet = () => {
		const node = dialog.current;
		if (!node?.open) return;
		// Restore focus immediately. Keep the closing sheet painted until its CSS transitions finish.
		node.close();
		const transitions = node.getAnimations();
		const release = () =>
			setSheet((current) => (current === sheet ? null : current));
		if (!transitions.length) return release();
		void Promise.allSettled(
			transitions.map((animation) => animation.finished),
		).then(release);
	};
	useLayoutEffect(() => {
		if (sheet) dialog.current?.showModal();
	}, [sheet]);

	return {
		editing,
		openSheet,
		closeSheet,
		key: sheet?.key,
		isOpen: () => dialog.current?.open && sheet?.key === sheetKey.current,
		dialogProps: {
			ref: dialog,
			onPointerDownCapture: (event: MouseEvent<HTMLDialogElement>) => {
				startedOutside.current = onBackdrop(event);
			},
			onClick: (event: MouseEvent<HTMLDialogElement>) => {
				if (startedOutside.current && onBackdrop(event)) closeSheet();
			},
			className:
				"journey-sheet bg-background mx-auto mt-auto max-h-[85dvh] w-full max-w-[428px] overflow-y-auto rounded-t-3xl pb-[env(safe-area-inset-bottom)] backdrop:bg-black/40 max-md:max-w-full",
			onCancel: (event: SyntheticEvent<HTMLDialogElement>) => {
				event.preventDefault();
				closeSheet();
			},
		},
	};
}
