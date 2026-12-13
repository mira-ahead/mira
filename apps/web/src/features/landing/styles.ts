export const wrap = "mx-auto w-[calc(100%-2*var(--gutter))]";

export const ring = "focus-visible:outline-3 focus-visible:outline-offset-5";

export const focus = `${ring} focus-visible:outline-current`;

export const press =
	"motion-safe:transition-[transform,box-shadow] motion-safe:duration-200 hover:shadow-[0_8px_20px_#30102729] motion-safe:hover:-translate-y-0.5 motion-safe:active:scale-[0.97]";

// Pair with `group` on the link.
export const nudge =
	"motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5 motion-safe:group-focus-visible:translate-x-0.5 motion-safe:group-focus-visible:-translate-y-0.5";

export const arrive = "motion-safe:animate-[arrive_480ms_ease-out_backwards]";

export const reveal =
	"motion-safe:supports-[animation-timeline:view()]:[animation:arrive_linear_both] motion-safe:supports-[animation-timeline:view()]:[animation-timeline:view()] motion-safe:supports-[animation-timeline:view()]:[animation-range:entry_0%_entry_30%]";

export const heading =
	"font-[760] leading-[1.09] tracking-[-0.045em] text-[clamp(3.2rem,4.65vw,4.45rem)] max-[1050px]:text-[5.35vw] max-[760px]:text-[clamp(2.45rem,9.5vw,3.5rem)] max-[760px]:text-center max-[760px]:text-balance";

export const textLink = `group inline-flex items-center gap-[0.45rem] border-b border-current pb-[3px] font-[650] ${focus}`;

export const twoColumns =
	"grid items-center gap-x-[8%] max-[1050px]:gap-x-[6%] max-[760px]:flex max-[760px]:flex-col max-[760px]:items-stretch";
