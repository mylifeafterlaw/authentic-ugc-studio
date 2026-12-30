import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import passUrl from "@/assets/morph/lawyer-pass.webp";
import { clamp01, CREAM, HERO_BACKGROUND, lightMask, smooth, span, type Frames } from "@/lib/morph";

// One screen of the lawyer-to-creator morph: the picture, the two lines and the
// light that turns the page from oxblood to cream. It draws whatever moment it
// is told to, and Opening.tsx, which repaints it every frame, keeps the time.

const SIZE = 800; // pixels across the canvas; matches the frames

export type Moment = {
  /** How far the picture and the first line have faded in, 0-1. */
  enter: number;
  /** Place in the rendered frames, 0-1. */
  at: number;
  /** How bright the ring light is, 0-1. */
  glow: number;
  /** How far its light has spread over the page, 0-1. */
  bloom: number;
  /** ms since the first line and the scales came in. */
  since: number;
  /** How far "Eight years in law." has gone, 0-1. */
  lawOut: number;
  /** How far "Now I make the case for your product." has arrived, 0-1. */
  adsIn: number;
};
export type MorphHandle = {
  paint: (moment: Moment, frames: Frames) => void;
  /** Put a single picture on the canvas in place of a frame. */
  show: (img: HTMLImageElement) => void;
  /** Fade the picture (not the light around it). */
  fade: (opacity: number) => void;
  /** The canvas's place on screen. */
  box: () => DOMRect;
  /** The first line, "Eight years in law." */
  firstLine: () => HTMLElement;
  /** The three phrases of the second line, which fly on to the hero's headline. */
  phrases: () => HTMLElement[];
};

// The two lines, set as features: one phrase in each is huge. Sizes follow the
// screen's width, and from lg up (beside the picture) its height too.
const SMALL_LINE = "block whitespace-nowrap leading-[1.05] lg:text-[min(4.9vw,9.2vh,88px)]";
const BIG_LINE = "block whitespace-nowrap leading-[0.92] lg:text-[min(10.8vw,20.4vh,194px)]";

const ADS = [
  { text: "Now I make", className: `${SMALL_LINE} text-[min(10.5vw,6.4vh)]` },
  { text: "the case", className: `${BIG_LINE} italic text-[min(23.6vw,14.5vh)] text-[#5C1220]` },
  { text: "for your product.", className: `${SMALL_LINE} mt-[0.12em] text-[min(10.5vw,6.4vh)]` },
];

const MorphStage = forwardRef<MorphHandle>((_, handle) => {
  const stage = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const dark = useRef<HTMLDivElement>(null);
  const ember = useRef<HTMLDivElement>(null);
  const halo = useRef<HTMLDivElement>(null);
  const pass = useRef<HTMLDivElement>(null);
  const before = useRef<HTMLParagraphElement>(null);
  const after = useRef<HTMLParagraphElement>(null);
  // The scales are as wide as the picture, the ring light only 0.7 of it. So
  // the picture starts at a size that fits the stage's width and grows to fill
  // its height as the beam curls in, always standing on the stage's floor.
  // On tall phones it also starts raised, so no empty band opens under the text.
  const fit = useRef({ from: 1, lift: 0 });
  const drawn = useRef("");

  useImperativeHandle(handle, () => {
    const draw = (a: HTMLImageElement, b?: HTMLImageElement, mix = 0) => {
      const key = `${a.src} ${b?.src} ${mix.toFixed(2)}`;
      const g = canvas.current?.getContext("2d");
      if (!g || key === drawn.current) return;
      drawn.current = key;
      g.clearRect(0, 0, SIZE, SIZE);
      g.globalAlpha = 1 - mix;
      g.drawImage(a, 0, 0, SIZE, SIZE);
      if (b && mix) {
        g.globalCompositeOperation = "lighter"; // the two add up to one solid picture
        g.globalAlpha = mix;
        g.drawImage(b, 0, 0, SIZE, SIZE);
        g.globalCompositeOperation = "source-over";
      }
      g.globalAlpha = 1;
    };
    return {
      show: (img) => draw(img),
      fade: (opacity) => void (canvas.current!.style.opacity = String(opacity)),
      box: () => canvas.current!.getBoundingClientRect(),
      firstLine: () => before.current!,
      phrases: () => [...after.current!.querySelectorAll<HTMLElement>("[data-phrase]")],
      paint: ({ enter, since, at, glow, bloom, lawOut, adsIn }, frames) => {
        content.current!.style.opacity = String(enter);
        const { from, lift } = fit.current;
        const growth = smooth(span(at, 0.26, 0.6));
        picture.current!.style.transform = `translate(-50%, ${-lift * (1 - growth)}px) scale(${from + (1 - from) * growth})`;
        // Jess's old work pass hangs on the scales: it swings to rest as they come
        // in, and lifts off just before the beam it hangs from starts to bend.
        const off = smooth(span(at, 0.17, 0.31));
        const swing = 11 * Math.exp(-since / 620) * Math.cos(since / 170) - 8 * off;
        const p = pass.current!.style;
        p.visibility = off >= 1 ? "hidden" : "visible";
        p.opacity = String(1 - smooth(span(off, 0.3, 0.95)));
        p.transform = `translate(-50%, ${-42 * off}%) rotate(${swing.toFixed(2)}deg)`;
        // Between two frames, blend them: it keeps slow moments fluid, and
        // softens fast ones like a camera would. Uses the nearest ones loaded.
        const want = at * (frames.length - 1);
        let lo = Math.floor(want);
        let hi = lo + 1;
        while (lo > 0 && !frames[lo]) lo--;
        while (hi < frames.length && !frames[hi]) hi++;
        const a = frames[lo] ?? frames[hi];
        const b = frames[hi];
        const part = (want - lo) / (hi - lo);
        // Where frames are still missing, fast moments would show double edges.
        const mix = hi - lo > 1 && at > 0.2 ? Math.round(part) : Math.round(part * 20) / 20;
        if (a) draw(a, b, a === b ? 0 : b ? mix : 0);
        // The light spreads outwards from the ring, clearing the oxblood to cream.
        const d = dark.current!;
        d.style.visibility = bloom >= 1 ? "hidden" : "visible";
        if (bloom > 0 && bloom < 1) {
          const box = d.getBoundingClientRect();
          const c = canvas.current!.getBoundingClientRect();
          const x = c.left + c.width / 2 - box.left;
          const y = c.top + c.height * 0.36 - box.top;
          const soft = c.width * 1.1;
          const reach = Math.hypot(Math.max(x, box.width - x), Math.max(y, box.height - y)) + soft;
          d.style.maskImage = lightMask(x, y, bloom * reach, soft, true);
        } else d.style.maskImage = "none";
        // White light looks grey on oxblood while it is faint, so red warms the
        // set first and the white takes over as the ring brightens.
        ember.current!.style.opacity = String((0.4 + 0.6 * clamp01(glow * 3)) * (1 - bloom));
        halo.current!.style.opacity = String(glow ** 1.7);
        before.current!.style.opacity = String(1 - lawOut);
        before.current!.style.transform = `translateY(${-18 * lawOut}px)`;
        [...after.current!.children].forEach((el, i) => {
          const on = smooth(span(adsIn, i * 0.16, 0.68 + i * 0.16));
          (el as HTMLElement).style.opacity = String(on);
          (el as HTMLElement).style.transform = on === 1 ? "none" : `translateY(${26 * (1 - on)}px)`;
        });
      },
    };
  }, []);

  useEffect(() => {
    const st = stage.current!;
    // Also catches the text changing height when the fonts arrive.
    const ro = new ResizeObserver(() => {
      if (!picture.current) return; // fires once more while being removed
      const end = Math.min(st.clientHeight, st.clientWidth / 0.72);
      const from = Math.min(1, document.documentElement.clientWidth / end, (st.clientWidth * 1.06) / end);
      fit.current = { from, lift: Math.max(0, st.clientHeight - end * from) * 0.5 };
      picture.current.style.width = picture.current.style.height = `${end}px`;
    });
    ro.observe(st);
    return () => ro.disconnect();
  }, []);

  return (
    <div className="relative h-full overflow-hidden" style={{ background: CREAM }}>
      <div ref={dark} className="absolute inset-0" style={{ background: HERO_BACKGROUND }} aria-hidden />
      <div ref={content} className="container relative flex h-full flex-col pb-14 pt-[76px] xl:max-w-[clamp(1200px,85.2vw,1640px)] lg:grid lg:grid-cols-[52%_48%] lg:items-stretch lg:pb-3 lg:pt-[72px]">
        <div className="relative z-10 grid shrink-0 text-center font-heading lg:self-center lg:text-left">
          <p ref={before} className="self-center [grid-area:1/1]" style={{ color: CREAM }}>
            <span className={`${SMALL_LINE} text-[min(14.5vw,8.6vh)]`}>Eight years</span>{" "}
            <em className={`${BIG_LINE} text-[min(29.5vw,17.5vh)]`} style={{ color: "#F2B8B5" }}>in law.</em>
          </p>
          <p ref={after} className="self-center text-foreground [grid-area:1/1]">
            {ADS.map(({ text, className }) => (
              <span key={text} className={`${className} opacity-0`}>
                <span data-phrase>{text}</span>{" "}
              </span>
            ))}
          </p>
        </div>
        <div ref={stage} className="relative min-h-0 flex-1">
          <div ref={picture} className="absolute bottom-0 left-1/2 origin-bottom">
            <div
              ref={ember}
              className="absolute -inset-[45%] opacity-0"
              style={{ background: "radial-gradient(circle closest-side at 50% 43%, rgba(196,58,62,0.62) 0%, rgba(176,42,54,0.44) 30%, rgba(150,32,48,0.19) 60%, rgba(140,28,46,0.05) 82%, rgba(140,28,46,0) 100%)" }}
              aria-hidden
            />
            <div
              ref={halo}
              className="absolute -inset-[32%] opacity-0"
              style={{ background: "radial-gradient(circle closest-side at 50% 40.6%, #fffdf8 0%, rgba(255,248,234,0.85) 49%, rgba(255,246,230,0) 98%)" }}
              aria-hidden
            />
            <canvas
              ref={canvas}
              width={SIZE}
              height={SIZE}
              role="img"
              aria-label="Scales of justice turning into a phone filming on a ring light"
              className="relative block h-full w-full"
              // Lets the floor shadow melt away instead of stopping at the picture's edge.
              style={{ maskImage: "linear-gradient(to right, transparent, #000 1.5%, #000 98.5%, transparent)" }}
            />
            {/* The pass is sized in em: 1em is 1.35% of the picture's width. */}
            <div className="absolute inset-0" style={{ containerType: "inline-size" }}>
              <div ref={pass} className="invisible absolute left-1/2 top-[15.5%] w-[21em] origin-top text-[1.35cqw]">
                <svg viewBox="0 0 210 116" className="block w-full" aria-hidden>
                  <path d="M102 94 L91 16 Q90 3 105 3 Q120 3 119 16 L108 94" stroke="#f2b8b5" strokeWidth="6" strokeLinejoin="round" fill="none" />
                  <rect x="97" y="88" width="16" height="16" rx="3" fill="#c9a184" />
                  <circle cx="105" cy="109" r="6" fill="none" stroke="#c9a184" strokeWidth="3.5" />
                </svg>
                <div className="-mt-[0.5em] rounded-[1.3em] bg-[#F8F1E4] px-[1.1em] pb-[1.1em] pt-[2.2em] text-center shadow-[0_1.6em_3em_-0.8em_rgba(20,4,8,0.75)]">
                  <span className="absolute left-1/2 top-[11.9em] h-[0.7em] w-[4em] -translate-x-1/2 rounded-full bg-[#5C1220]" />
                  <img src={passUrl} alt="Jess at work as a lawyer" className="block aspect-[4/5] w-full rounded-[0.6em] object-cover" />
                  <span className="mt-[0.35em] block font-heading text-[2.5em] leading-none text-[#5C1220]">Jess Cousin</span>
                  <span className="mt-[0.5em] block font-body text-[1.35em] font-bold uppercase leading-none tracking-[0.22em] text-[#3b2326]">Lawyer</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
MorphStage.displayName = "MorphStage";

export default MorphStage;
