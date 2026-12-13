import {
	type CSSProperties,
	Fragment,
	useEffect,
	useLayoutEffect,
	useRef,
} from "react";

// Elements marked `data-reveal` get `data-in` once they scroll into view.
// The hidden state only applies while `data-motion` is set, so reduced-motion
// users and non-supporting browsers always see the content.
export function useReveal() {
	const root = useRef<HTMLDivElement>(null);

	useLayoutEffect(() => {
		const container = root.current;
		if (
			!container ||
			!("IntersectionObserver" in window) ||
			window.matchMedia("(prefers-reduced-motion: reduce)").matches
		)
			return;
		const targets = container.querySelectorAll("[data-reveal]");
		const observer = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					if (!entry.isIntersecting) continue;
					entry.target.setAttribute("data-in", "");
					observer.unobserve(entry.target);
				}
			},
			{ rootMargin: "0px 0px -10% 0px", threshold: 0.12 },
		);
		container.setAttribute("data-motion", "");
		for (const target of targets) observer.observe(target);
		return () => {
			observer.disconnect();
			container.removeAttribute("data-motion");
			for (const target of targets) target.removeAttribute("data-in");
		};
	}, []);

	return root;
}

export function delay(ms: number): CSSProperties {
	return { "--d": `${ms}ms` } as CSSProperties;
}

// Splits a headline into words that rise one after another. Put
// `data-reveal="words"` on the heading that renders it.
export function Words({ text }: { text: string }) {
	let index = 0;
	return text.split("\n").map((line, lineIndex) => (
		<Fragment key={line}>
			{lineIndex > 0 && <br />}
			{line.split(" ").map((word, wordIndex) => (
				<Fragment key={`${word}-${wordIndex}`}>
					{wordIndex > 0 && " "}
					<span className="word">
						<span style={{ "--i": index++ } as CSSProperties}>{word}</span>
					</span>
				</Fragment>
			))}
		</Fragment>
	));
}

export function useOverscrollColor() {
	useEffect(() => {
		const html = document.documentElement;
		const narrow = window.matchMedia("(max-width: 900px)");
		const update = () => {
			const inLowerHalf =
				window.scrollY + window.innerHeight / 2 > html.scrollHeight / 2;
			html.style.backgroundColor = inLowerHalf
				? "#17184f"
				: narrow.matches
					? "#fbd5c5"
					: "#f6a69a";
		};
		update();
		window.addEventListener("scroll", update, { passive: true });
		window.addEventListener("resize", update);
		return () => {
			window.removeEventListener("scroll", update);
			window.removeEventListener("resize", update);
			html.style.backgroundColor = "";
		};
	}, []);
}
