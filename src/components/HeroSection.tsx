import { Suspense, lazy, useCallback, useEffect, useRef, useState, useLayoutEffect } from "react";
import { flushSync } from "react-dom";
import { easedFloatAt, FLOAT_PX } from "@/lib/float";
import { AnimatePresence, motion, useScroll, useTransform } from "framer-motion";

import { Play, ChevronDown, ArrowRight } from "lucide-react";
import { trackClick } from "@/lib/analytics";
import BrandWatermark from "@/components/BrandWatermark";
import NameMark from "@/components/NameMark";
import humePoster from "@/assets/thumbs/08-dark.jpg";
// Copies with the wooden box above Jess's head retouched out: at the top of a
// phone it looks like a crooked notch.
import humePreviewA from "@/assets/hero/hume-hook-a-preview.mp4";
import humePreviewB from "@/assets/hero/hume-hook-b-preview.mp4";
import humePreviewC from "@/assets/hero/hume-hook-c-preview.mp4";
import humePreviewD from "@/assets/hero/hume-hook-d-preview.mp4";
import evolvePoster from "@/assets/thumbs/30-dark.jpg";
import issaPoster from "@/assets/thumbs/34-dark.jpg";
import { r2 } from "@/lib/media";
import { can3D, force3D, markSlow3D } from "@/lib/webgl";
import { HERO_BACKGROUND, type OpeningStage } from "@/lib/morph";
import openingFirst from "@/assets/morph/opening-first.webp";

// three.js is only downloaded on desktop, when the 3D phone is used.
const Phone3D = lazy(() => import("@/components/Phone3D"));
const DESKTOP_3D = "(min-width: 1280px) and (prefers-reduced-motion: no-preference)";
// Featured videos. The first hook of the first video loops silently on load
// (preview = the hook only, under 1 MB); brands pick a video and a hook, and
// "Watch with sound" plays the full version of whatever is selected.
type Hook = { label: string; video: string; preview: string };

type Review = { quote: string; name: string; role: string };
const FEATURED: { name: string; poster: string; hooks: Hook[]; review: Review }[] = [
  {
    name: "Hume Health",
    poster: humePoster,
    review: {
      quote:
        "Jess was a pleasure to work with on our Band 2.0 campaign. She had a fast turnaround, delivered everything promptly, and was highly professional and detail-oriented throughout the process. She followed the creative brief closely, making the review process smooth and efficient. We’d be happy to work with her again.",
      name: "Ef Barte",
      role: "Marketing Coordinator, Hume Health",
    },
    hooks: [
      { label: "A", video: r2("hume-band2-hook3-clean.mp4"), preview: humePreviewA },
      { label: "B", video: r2("hume-band2-hook1-clean.mp4"), preview: humePreviewB },
      { label: "C", video: r2("hume-band2-hook2-clean.mp4"), preview: humePreviewC },
      { label: "D", video: r2("hume-band2-hook4-clean.mp4"), preview: humePreviewD },
    ],
  },
  {
    name: "Evolve",
    poster: evolvePoster,
    review: {
      quote:
        "I was impressed with how professional the experience was all the way through and really appreciate the edits. The delivery of the hooks and the CTA was done really well too and the whole thing was a great representation of what I was after so overall am very happy.",
      name: "Sam",
      role: "Co-founder, Evolve",
    },
    hooks: [
      { label: "A", video: r2("evolve-hook-a.mp4"), preview: r2("evolve-hook-a-preview.mp4") },
      { label: "B", video: r2("evolve-hook-b.mp4"), preview: r2("evolve-hook-b-preview.mp4") },
    ],
  },
  {
    name: "Issa Compass",
    poster: issaPoster,
    review: {
      quote:
        "Working with Jess incredibly rewarding. She is conscientious with the brand guidelines, the messaging, and the objectives without having to be told anything twice. I’d highly recommend engaging her as a creator if you want realistic but professional grade scripts and execution!",
      name: "Selene",
      role: "Issa Compass",
    },
    // One hook only: the hook picker is hidden for single-hook videos.
    hooks: [{ label: "A", video: r2("R2%20upload%204/issa-visa.mp4"), preview: r2("R2%20upload%204/issa-visa-preview.mp4") }],
  },
];


// Posters for the 3D phones, in FEATURED order.
const POSTERS = FEATURED.map((f) => f.poster);

type Props = {
  /** How far the opening that covers the hero has got. */
  opening?: OpeningStage;
};

// A side phone's name: plain text centred in the strip of the phone that shows
// past the front one, so it never runs under or over it. `hidden` is how much
// of the side phone's width the front one covers.
const SideName = ({ name, side, hidden, className }: { name: string; side: "left" | "right"; hidden: string; className: string }) => (
  <span
    className={`absolute text-center whitespace-nowrap font-body font-medium text-[#F4ECDC] ${className}`}
    style={side === "right" ? { left: hidden, right: 0 } : { left: 0, right: hidden }}
  >
    {name}
  </span>
);

// The look of the 3D phones' edge, for the flat cards.
const PHONE_FRAME = "0 0 0 5px #150b0d, 0 0 0 6.5px #c9a184, 0 42px 72px -24px rgba(0,0,0,0.62)";

const HeroSection = ({ opening = "done" }: Props) => {
  const [playing, setPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [featIdx, setFeatIdx] = useState(0);
  // Which way the last switch went (1 = to the next client, -1 = back), so the
  // review swings the same way as the phones.
  const [dir, setDir] = useState(1);
  const [hookIdx, setHookIdx] = useState(0);
  // Nothing plays on load: the poster shows until a hook is hovered or tapped,
  // then that hook loops silently.
  const [previewing, setPreviewing] = useState(false);
  // The opening's phone films our first hook: Opening starts this video and
  // draws it on the phone it flies in, so it plays on here without a break. The
  // buttons ease in once the hook has finished, or as soon as it is hovered.
  const [arriving, setArriving] = useState(false);
  const [landed, setLanded] = useState(false);
  const [intro] = useState(opening !== "done");
  const waiting = opening === "loading" || opening === "playing" || opening === "flying";
  useEffect(() => {
    // From the start, so the clip is ready by the time the phone lights up.
    if (opening === "loading" || opening === "playing") setArriving(true);
    if (opening === "landed") setLanded(true);
    if (opening === "skipped") setArriving(false);
  }, [opening]);
  useEffect(() => {
    if (!arriving || !landed) return;
    const t = setTimeout(() => setArriving(false), 5000); // if autoplay is refused
    return () => clearTimeout(t);
  }, [arriving, landed]);
  // After the opening, the rest of the hero eases in piece by piece.
  // (0.001, not 0: the browser then draws it all under the opening, not in one
  // go at the landing.) What sits above the headline comes down to it.
  const easeIn = (delay: number, from = 16) =>
    intro && {
      initial: { opacity: 0.001, y: from },
      animate: waiting ? { opacity: 0.001, y: from } : { opacity: 1, y: 0 },
      transition: { duration: 0.8, delay, ease: [0.22, 1, 0.36, 1] as const },
    };
  // Respect reduced-motion: no silent preview loop, just the poster.
  const [loopOk, setLoopOk] = useState(true);
  useEffect(() => {
    setLoopOk(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  // 3D phone on wide screens with motion allowed and WebGL available.
  const slotRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [hoverSide, setHoverSide] = useState<"left" | "right" | null>(null);
  const [use3D, setUse3D] = useState(false);
  const [ready3D, setReady3D] = useState(false);
  // At once, so the flat cards and the 3D phones swap within one picture.
  const markReady = useCallback(() => flushSync(() => setReady3D(true)), []);
  // Phone3D reports a low frame rate: switch to the flat cards for good.
  const markSlow = useCallback(() => {
    if (force3D()) return;
    markSlow3D();
    setUse3D(false);
    setReady3D(false);
  }, []);
  useEffect(() => {
    const mq = window.matchMedia(DESKTOP_3D);
    const gl = can3D();
    const update = () => {
      const on = gl && mq.matches && opening === "done"; // 3D waits: loading it would make the opening stutter
      setUse3D(on);
      if (!on) setReady3D(false);
    };
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [opening]);
  const feat = FEATURED[featIdx];
  const nextIdx = (featIdx + 1) % FEATURED.length;
  const next = FEATURED[nextIdx];
  const prevIdx = (featIdx - 1 + FEATURED.length) % FEATURED.length;
  const prev = FEATURED[prevIdx];
  const hook = feat.hooks[hookIdx];

  // Until the visitor touches anything in the hero, the featured clients
  // (review + video cover) rotate on their own. Any click, hover preview or
  // play stops the rotation for good.
  const [touched, setTouched] = useState(false);
  // Hovering the review or the video pauses the rotation (without stopping it).
  const [hovering, setHovering] = useState(false);
  useEffect(() => {
    if (touched || hovering || playing || previewing || arriving || opening !== "done" || !loopOk) return;
    const t = setInterval(() => {
      setDir(1);
      setFeatIdx((i) => (i + 1) % FEATURED.length);
      setHookIdx(0);
    }, 6000);
    return () => clearInterval(t);
  }, [touched, hovering, playing, previewing, arriving, opening, loopOk]);

  const playFull = () => requestAnimationFrame(() => videoRef.current?.play().catch(() => {}));
  const pickFeat = (i: number) => {
    setTouched(true);
    if (i === featIdx) return;
    trackClick(`Featured: ${FEATURED[i].name}`, "hero");
    setDir(i === (featIdx + 1) % FEATURED.length ? 1 : -1);
    setFeatIdx(i);
    setHookIdx(0);
    setArriving(false);
    setPreviewing(false);
    if (playing) playFull();
  };
  const pickHook = (i: number) => {
    setTouched(true);
    setHookIdx(i);
    if (playing) playFull();
    else setPreviewing(true);
  };

  // Studio light and watermark depth: the cursor's position over the hero is
  // eased into CSS variables (--hero-mx/--hero-my, -1..1). Desktop pointers
  // with motion allowed only; the loop stops once it has caught up.
  const sectionRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || !loopOk || !window.matchMedia("(pointer: fine)").matches) return;
    const cur = { x: 0.4, y: -0.4 };
    const want = { x: 0.4, y: -0.4 };
    let raf = 0;
    const step = () => {
      cur.x += (want.x - cur.x) * 0.08;
      cur.y += (want.y - cur.y) * 0.08;
      el.style.setProperty("--hero-mx", cur.x.toFixed(4));
      el.style.setProperty("--hero-my", cur.y.toFixed(4));
      raf = Math.abs(want.x - cur.x) + Math.abs(want.y - cur.y) > 0.002 ? requestAnimationFrame(step) : 0;
    };
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      want.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      want.y = ((e.clientY - r.top) / r.height) * 2 - 1;
      if (!raf) raf = requestAnimationFrame(step);
    };
    el.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      el.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, [loopOk]);

  // The flat cards float too: until the 3D takes over, and everywhere it doesn't run.
  const sideRefs = useRef<Record<"left" | "right", HTMLDivElement | null>>({ left: null, right: null });
  const floating = loopOk && !ready3D && (landed || opening === "done");
  const calm = useRef([0, 0]); // how much the front and the side cards float, 0-1
  useLayoutEffect(() => {
    const cards = () => [
      { el: slotRef.current, i: 0, kind: 0 },
      { el: sideRefs.current.right, i: 1, kind: 1 },
      { el: sideRefs.current.left, i: 2, kind: 1 },
    ];
    if (!floating) {
      for (const { el } of cards()) if (el) el.style.translate = "";
      return;
    }
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const by = 1 - Math.exp(-Math.min(0.1, (now - last) / 1000) * 2.5);
      last = now;
      calm.current[0] += ((playing ? 0 : 1) - calm.current[0]) * by; // a playing video stays put
      calm.current[1] += (1 - calm.current[1]) * by;
      if (window.scrollY < window.innerHeight)
        for (const { el, i, kind } of cards()) if (el) el.style.translate = `0 ${(-easedFloatAt(i) * FLOAT_PX * calm.current[kind]).toFixed(2)}px`;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [floating, playing]);

  // Flat cards (phones, tablets): they lie back and shrink a little as they are
  // scrolled away. The 3D phones do their own version of this (Phone3D).
  const { scrollY } = useScroll();
  const tilts = !ready3D && !playing && loopOk;
  const leaving = useTransform(scrollY, (y) => {
    const t = Math.min(1, Math.max(0, (y / window.innerHeight - 0.16) / 0.7));
    if (!tilts || !t) return "none";
    const e = t * t * (3 - 2 * t);
    return `perspective(1000px) rotateX(${(e * 34).toFixed(2)}deg) rotateY(${(e * 14).toFixed(2)}deg) rotateZ(${(e * -4).toFixed(2)}deg) scale(${(1 - e * 0.08).toFixed(4)})`;
  });

  const scrollTo = (id: string) =>
    document.querySelector(id)?.scrollIntoView({ behavior: "smooth" });

  const handlePlay = () => {
    trackClick(`Watch: ${feat.name} hook ${hook.label}`, "hero");
    setTouched(true);
    setPlaying(true);
    // allow the element to mount/controls to show, then play
    requestAnimationFrame(() => videoRef.current?.play().catch(() => {}));
  };

  const controls = `transition-opacity duration-500 ${arriving && !hovering && !previewing ? "opacity-0 focus-within:opacity-100 focus-visible:opacity-100" : intro && !hovering && !previewing ? "delay-300" : ""}`;

  // The front video screen. In the flat card, or on desktop laid over the 3D
  // phone's glass, which tilts it in step with the phone.
  const screen = (
    <motion.div
      key={`front-${feat.name}`}
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.45, ease: "easeOut" }}
      className="relative w-full h-full"
    >
      {playing ? (
        <video
          ref={videoRef}
          src={hook.video}
          poster={feat.poster}
          controls
          autoPlay
          playsInline
          className="w-full h-full object-cover"
        />
      ) : (
        <>
          <img
            src={feat.poster}
            alt={`${feat.name} video by Jess Cousin`}
            className="absolute inset-0 w-full h-full object-cover"
          />
          <AnimatePresence>
            {loopOk && (previewing || arriving) && (
              <motion.video
                key={hook.preview}
                // Softens as it goes, so its last picture and the cover never show as two faces.
                exit={{ opacity: 0, filter: "blur(14px)", transition: { duration: 0.4 } }}
                src={hook.preview}
                poster={arriving ? openingFirst : undefined}
                muted
                loop={previewing}
                onEnded={() => setArriving(false)}
                autoPlay={!arriving}
                preload="auto"
                playsInline
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
              />
            )}
          </AnimatePresence>
          {/* play affordance */}
          <button
            onClick={handlePlay}
            data-hero-controls
            aria-label={`Watch ${feat.name}, hook ${hook.label}, with sound`}
            className={`absolute inset-0 flex flex-col items-center gap-3 pt-[129%] group ${controls}`} // clear of the face; the % is of the width
          >
            <span className="w-16 h-16 rounded-full bg-[#F4ECDC] shadow-elevated flex items-center justify-center transition-transform group-hover:scale-110">
              <Play className="w-7 h-7 text-[#5C1220] ml-1" fill="currentColor" />
            </span>
            <span className="font-body text-sm font-semibold text-[#F4ECDC] bg-[#5C1220]/70 backdrop-blur-sm px-3 py-1 rounded-full">
              Watch with sound
            </span>
          </button>
        </>
      )}

      {/* Hook buttons: under the play button; move to the top edge while the video plays.
          Only shown when the video has more than one hook. */}
      {feat.hooks.length > 1 && (
      <div
        className={`absolute left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 rounded-full pl-2.5 pr-1 py-1 ${controls} ${playing ? "top-2.5" : "top-[calc(61.1%+7.1rem)]"}`}
        style={{ background: "rgba(46,20,25,0.55)", backdropFilter: "blur(6px)" }}
        data-hero-controls
        role="group"
        aria-label="Choose a hook"
        onMouseLeave={() => !playing && setPreviewing(false)}
      >
        <span className="font-body text-[0.55rem] uppercase tracking-[0.16em] font-semibold mr-0.5" style={{ color: "rgba(244,236,220,0.8)" }}>
          Hooks
        </span>
        {feat.hooks.map((h, i) => {
          const on = i === hookIdx;
          return (
            <button
              key={h.label}
              type="button"
              aria-pressed={on}
              aria-label={`Hook ${h.label}`}
              onPointerEnter={(e) => e.pointerType === "mouse" && !playing && pickHook(i)}
              onClick={() => pickHook(i)}
              className="font-body text-[0.65rem] font-semibold rounded-full w-6 h-6 flex items-center justify-center transition-colors"
              style={{
                border: "1px solid rgba(244,236,220,0.85)",
                background: on ? "#F4ECDC" : "transparent",
                color: on ? "#5C1220" : "#F4ECDC",
              }}
            >
              {h.label}
            </button>
          );
        })}
      </div>
      )}
    </motion.div>
  );

  return (
    <section
      id="hero"
      // Any click or tap anywhere in the hero (arrow, tabs, hooks, video,
      // buttons) stops the rotation for good.
      ref={sectionRef}
      onPointerDownCapture={() => setTouched(true)}
      className="relative min-h-screen overflow-hidden"
      style={{ background: HERO_BACKGROUND }}
    >
      <BrandWatermark />
      {/* Studio light: a soft warm pool that follows the cursor across the
          whole hero, so the text and the 3D phones share one light. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0"
        style={{
          background:
            "radial-gradient(48vw circle at calc(50% + var(--hero-mx, 0.4) * 50%) calc(50% + var(--hero-my, -0.4) * 50%), rgba(255,226,210,0.085), rgba(242,184,181,0.03) 45%, transparent 70%)",
          mixBlendMode: "screen",
        }}
      />
      {/* Explicit grid placement (rather than source order) so mobile can slot
          the video between the headline and the rest of the copy, while desktop
          keeps all the text stacked in column 1 with the video beside it. */}
      {/* Wide screens: the row grows with the window so the text keeps its place
          near the left instead of drifting to the middle. Navbar matches. */}
      <div className="container xl:max-w-[clamp(1200px,85.2vw,1640px)] relative z-10 grid grid-cols-1 lg:grid-cols-2 lg:grid-rows-[auto_auto] items-center gap-y-3 sm:gap-y-6 gap-x-10 lg:gap-x-8 lg:gap-y-3 pt-16 sm:pt-20 pb-16 lg:py-24 min-h-screen">
        {/* Headline cluster — script name, small-caps credential kicker with
            lead-rule, then the single full-size serif headline. Above the video
            on mobile; top of column 1 on desktop. */}
        <motion.div
          initial={intro ? false : { opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
          className="order-1 lg:col-start-1 lg:row-start-1 lg:self-end text-center lg:text-left lg:pl-8 xl:pl-16"
        >
          <motion.p id="hero-name" {...easeIn(0.08, -12)} className="flex justify-center lg:justify-start mb-4" style={{ color: "#F2B8B5" }}>
            <NameMark className="w-[150px] sm:w-[185px]" />
          </motion.p>
          <motion.p {...easeIn(0, -8)} className="flex items-center gap-2.5 justify-center lg:justify-start mb-3">
            <span aria-hidden="true" className="inline-block w-6 h-[2px] champagne" />
            <span className="font-body text-[min(0.75rem,3.1vw)] sm:text-sm font-bold uppercase tracking-[0.16em] sm:tracking-[0.28em]" style={{ color: "#F4ECDC" }}>
              UGC creator · former lawyer
            </span>
            {/* Trailing rule balances the centred kicker on mobile; desktop is
                left-aligned so it keeps the single leading rule only. */}
            <span aria-hidden="true" className="inline-block w-6 h-[2px] lg:hidden champagne" />
          </motion.p>
          {/* Headline lifts off the field: a near-black soft drop shadow plus a
              nudge from the shared cream to near-white ivory. The payoff words
              take a blush pink — the oxblood family lightened — so the
              promise a brand cares about carries the emphasis. */}
          {/* The opening's line lands on these three phrases: keep its wording and font. */}
          <h1
            data-hero-line
            className="font-heading text-[min(9.6vw,2.75rem)] lg:text-[clamp(2.4rem,3.5vw,4.1rem)] leading-[1.1] mb-3.5 lg:whitespace-nowrap lg:-mr-40"
            style={{ color: "#FFFAF0", textShadow: "0 2px 18px rgba(20,4,8,0.55)" }}
          >
            {/* Says what the opening says, for anyone who skipped it or has seen it. */}
            <motion.span {...easeIn(0.04, -8)} className="block">Eight years in&nbsp;law.</motion.span>
            <span data-phrase>Now I make</span>{" "}
            <em data-phrase style={{ color: "#F2B8B5" }}>the&nbsp;case</em>
            <br />
            <span data-phrase>for your product.</span>
          </h1>
          <motion.p {...easeIn(0.12, -8)} className="font-body text-base sm:text-lg min-[1600px]:text-xl font-medium max-w-md min-[1600px]:max-w-lg mx-auto lg:mx-0 mb-1 sm:mb-4" style={{ color: "rgba(244,236,220,0.88)" }}>
            If people are interested but don&rsquo;t buy, something&rsquo;s putting them off. I&nbsp;find out what it is, then make a video ad that answers&nbsp;it.
          </motion.p>
        </motion.div>

        {/* Rest of the copy — below the video on mobile, continues column 1 on desktop */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.15 }}
          {...easeIn(0.22)}
          className="order-3 lg:col-start-1 lg:row-start-2 lg:self-start text-center lg:text-left flex flex-col lg:pl-8 xl:pl-16"
        >
          <div className="w-12 h-[3px] rounded-full mx-auto lg:mx-0 champagne" />

          {/* Niches row — led by a small Union Jack (inline SVG, not the emoji:
              Windows renders the flag emoji as the letters "GB"). The flag
              replaces the word BRITISH as the nationality signal. */}
          <p className="mt-4 mb-7 font-body text-xs sm:text-sm tracking-[0.2em] uppercase" style={{ color: "rgba(240,205,190,0.7)" }}>
            <svg
              viewBox="0 0 60 30"
              className="inline-block w-5 sm:w-6 h-auto shrink-0 rounded-[2px] align-[-2px] mr-2"
              role="img"
              aria-label="British creator"
            >
              <rect width="60" height="30" fill="#012169" />
              <path d="M0,0 60,30 M60,0 0,30" stroke="#ffffff" strokeWidth="6" />
              <path d="M0,0 60,30 M60,0 0,30" stroke="#C8102E" strokeWidth="2.6" />
              <path d="M30,0 V30 M0,15 H60" stroke="#ffffff" strokeWidth="10" />
              <path d="M30,0 V30 M0,15 H60" stroke="#C8102E" strokeWidth="6" />
            </svg>
            Beauty · Wellness · Tech ·<br className="sm:hidden" /> Travel · Lifestyle&nbsp;+
          </p>

          {/* Third-party proof — editorial pull-quote, above the fold */}
          <figure
            className="relative max-w-md min-[1600px]:max-w-lg mx-auto lg:mx-0 mt-1 pl-6 text-left"
            onMouseEnter={() => setHovering(true)}
            onMouseLeave={() => setHovering(false)}
          >
            <span
              aria-hidden="true"
              className="absolute left-0 -top-3 font-heading text-5xl leading-none select-none"
              style={{ color: "rgba(244,236,220,0.55)" }}
            >
              &ldquo;
            </span>
            <span
              aria-hidden="true"
              className="absolute left-1 top-3 bottom-3 w-px"
              style={{ background: "linear-gradient(to bottom, rgba(244,236,220,0.5), transparent)" }}
            />
            {/* Label + progress: makes it clear there are more reviews to flick through */}
            <div className="flex items-center gap-3 mb-2.5">
              <span className="font-body text-[0.65rem] font-semibold uppercase tracking-[0.2em]" style={{ color: "rgba(244,236,220,0.75)" }}>
                Client reviews
              </span>
              <div className="flex items-center gap-1.5">
                {FEATURED.map((f, i) => (
                  <button
                    key={f.name}
                    type="button"
                    onClick={() => pickFeat(i)}
                    aria-label={`Review from ${f.name}`}
                    aria-current={i === featIdx}
                    className={`h-1.5 rounded-full transition-all ${i === featIdx ? "champagne" : ""}`}
                    style={{
                      width: i === featIdx ? 26 : 6,
                      backgroundColor: i === featIdx ? undefined : "rgba(244,236,220,0.35)",
                    }}
                  />
                ))}
              </div>
              <span className="font-body text-[0.65rem] font-medium" style={{ color: "rgba(244,236,220,0.6)" }}>
                {featIdx + 1} of {FEATURED.length}
              </span>
            </div>
            {/* The review follows the featured video that's selected */}
            <div className="flex items-center gap-4">
            {/* Swings in the same direction as the phones (new review from the
                right when moving on), with a slight 3D turn. */}
            <div className="flex-1" style={{ perspective: 900 }}>
            <AnimatePresence mode="wait" initial={false} custom={dir}>
            <motion.div
              key={feat.name}
              custom={dir}
              variants={{
                enter: (d: number) => (loopOk ? { opacity: 0, x: 36 * d, rotateY: -18 * d } : { opacity: 0 }),
                center: { opacity: 1, x: 0, rotateY: 0 },
                exit: (d: number) => (loopOk ? { opacity: 0, x: -36 * d, rotateY: 18 * d } : { opacity: 0 }),
              }}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              style={{ transformOrigin: dir > 0 ? "left center" : "right center" }}
            >
              <blockquote className="font-body italic text-xs min-[1600px]:text-[0.84rem] leading-relaxed" style={{ color: "rgba(244,236,220,0.85)" }}>
                {feat.review.quote}
              </blockquote>
              <figcaption className="mt-2 font-body text-xs not-italic" style={{ color: "rgba(244,236,220,0.6)" }}>
                <span className="font-semibold" style={{ color: "rgba(244,236,220,0.9)" }}>{feat.review.name}</span> · {feat.review.role}
              </figcaption>
            </motion.div>
            </AnimatePresence>
            </div>
            {/* Next client: switches the review and the video beside it */}
            <button
              type="button"
              onClick={() => pickFeat((featIdx + 1) % FEATURED.length)}
              aria-label="Next client review and video"
              className="shrink-0 w-10 h-10 rounded-full flex items-center justify-center champagne shadow-[0_6px_18px_-6px_rgba(0,0,0,0.5)] transition-[filter,transform] hover:brightness-110 hover:scale-105"
              style={{ color: "#5C1220" }}
            >
              <ArrowRight className="w-4 h-4" />
            </button>
            </div>
          </figure>

        </motion.div>

        {/* Visuals: dominant phone (video) in front, smaller still behind */}
        <motion.div
          initial={intro ? false : { opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.7, delay: 0.2 }}
          className="order-2 lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:self-center relative flex flex-col items-center justify-center xl:pl-20"
        >
          <div className="relative flex flex-col items-center min-[1600px]:[@media(min-height:880px)]:scale-[1.15]">
          <motion.div className="relative" style={{ transform: leaving }}>
          {/* Back cards: the other two featured videos fan out behind the
              front phone, one each side. Clicking one brings it to the front. */}
          {[
            { f: prev, idx: prevIdx, side: "left" as const },
            { f: next, idx: nextIdx, side: "right" as const },
          ].map(({ f, idx, side }) => (
          <div
            key={side}
            ref={(el) => {
              sideRefs.current[side] = el;
            }}
            className={`hidden sm:block absolute top-1/2 -translate-y-1/2 w-[160px] lg:w-[185px] ${ready3D ? "z-20" : "z-0"} ${
              side === "right"
                ? "right-0 translate-x-[68%] lg:translate-x-[66%]"
                : "left-0 -translate-x-[68%] lg:-translate-x-[66%]"
            }`}
          >
          <motion.button
            key={`back-${side}-${f.name}`}
            type="button"
            onClick={() => pickFeat(idx)}
            onMouseEnter={() => setHoverSide(side)}
            onMouseLeave={() => setHoverSide(null)}
            aria-label={`Show the ${f.name} video`}
            // 3D mode: the card itself is drawn by the 3D side phone, so this
            // is an invisible click target over it, trimmed where it would overlap the front screen.
            style={ready3D ? { clipPath: side === "right" ? "inset(0 0 0 26%)" : "inset(0 26% 0 0)" } : { boxShadow: PHONE_FRAME }}
            initial={{ opacity: 0, x: side === "right" ? -40 : 40, rotate: 0 }}
            animate={waiting ? { opacity: 0.001, x: side === "right" ? -40 : 40, rotate: 0 } : { opacity: 1, x: 0, rotate: side === "right" ? 6 : -6 }}
            transition={{ duration: opening === "done" ? 0.5 : 0.9, ease: [0.22, 1, 0.36, 1] }}
            className={`group/back relative block w-full aspect-[9/19] rounded-[1.8rem] overflow-hidden ${ready3D ? "" : "shadow-[0_30px_60px_-24px_rgba(0,0,0,0.7)] ring-1 ring-[#F4ECDC]/15"}`}
          >
            <img
              src={f.poster}
              alt=""
              className={`w-full h-full object-cover brightness-[0.62] transition-[filter] duration-300 group-hover/back:brightness-90 ${ready3D ? "opacity-0" : ""}`}
            />
            {/* In 3D the name is drawn on the phone itself (see labelRefs). */}
            {!ready3D && (
              <>
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[30%]"
                  style={{ background: "linear-gradient(to top, rgba(46,20,25,0.85), rgba(46,20,25,0.5) 45%, transparent)" }}
                />
                <SideName name={f.name} side={side} hidden="44%" className="bottom-4 text-[0.7rem]" />
              </>
            )}
          </motion.button>
          </div>
          ))}

          {/* The flat card wears a slim version of the 3D phones' frame, so the
              opening's phone lands as the same phone on every screen. */}
          <div
            ref={slotRef}
            data-hero-phone
            className={
              ready3D
                ? "relative w-[270px] aspect-[9/19] shrink-0 z-10"
                : "relative w-[210px] sm:w-[250px] lg:w-[270px] aspect-[9/19] rounded-[2rem] overflow-hidden shadow-[0_42px_72px_-24px_rgba(0,0,0,0.62)] ring-1 ring-[#F4ECDC]/15 shrink-0 z-10 bg-[#2E1419]"
            }
            style={ready3D ? undefined : { boxShadow: PHONE_FRAME }}
            onMouseEnter={() => setHovering(true)}
            onMouseLeave={() => setHovering(false)}
          >
            {/* Desktop: the featured videos as a fan of 3D phones (Blender
                model), with a soft blush halo behind. Until it has loaded, and
                on phones/tablets, the flat cards show. */}
            {ready3D && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-x-40 -inset-y-24"
                style={{ background: "radial-gradient(closest-side, rgba(242,184,181,0.2), rgba(242,184,181,0.06) 55%, transparent)" }}
              />
            )}
            {use3D && (
              <Suspense fallback={null}>
                <Phone3D
                  posters={POSTERS}
                  active={featIdx}
                  hover={hoverSide}
                  flat={playing}
                  settled // the flat cards are already in place, so the 3D ones start there too
                  anchor={slotRef}
                  screen={screenRef}
                  labels={labelRefs}
                  onReady={markReady}
                  onSlow={markSlow}
                />
              </Suspense>
            )}
            {/* One name plate per 3D phone, the size of its screen. Phone3D moves
                each with its phone and shows it while that phone is at the side. */}
            {ready3D &&
              FEATURED.map((f, i) => (
                <div
                  key={f.name}
                  ref={(el) => {
                    labelRefs.current[i] = el;
                  }}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{ opacity: 0 }}
                >
                  {i !== featIdx && (
                    <SideName name={f.name} side={i === nextIdx ? "right" : "left"} hidden="50%" className="bottom-6 text-[1.05rem]" />
                  )}
                </div>
              ))}
            <div
              ref={screenRef}
              className="absolute inset-0 rounded-[2rem] overflow-hidden bg-[#2E1419]"
              style={ready3D ? { willChange: "transform" } : undefined}
            >
              {screen}
              {/* Glass glare: slides across as the phone turns (moved by Phone3D). */}
              {ready3D && (
                <div
                  data-glare
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-30 transition-opacity duration-500"
                  style={{
                    background:
                      "linear-gradient(112deg, transparent 38%, rgba(255,250,240,0.13) 47%, rgba(255,250,240,0.05) 53%, transparent 62%)",
                    backgroundSize: "260% 100%",
                    mixBlendMode: "screen",
                  }}
                />
              )}
            </div>
          </div>
          </motion.div>

          {/* Featured picker: choose the video, then the hook */}
          <motion.div {...easeIn(0.3)} className="relative z-20 mt-5 flex flex-col items-center gap-2.5">
            <div
              className="flex items-center gap-5"
              role="tablist"
              aria-label="Featured videos"
            >
              {FEATURED.map((f, i) => {
                const on = i === featIdx;
                return (
                  <button
                    key={f.name}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => pickFeat(i)}
                    className={`font-body text-xs py-1 border-b-[1.5px] transition-colors ${on ? "font-semibold champagne-underline" : "font-medium hover:!text-[#F4ECDC]"}`}
                    style={
                      on
                        ? { color: "#F4ECDC" }
                        : { color: "rgba(244,236,220,0.5)", borderColor: "transparent" }
                    }
                  >
                    {f.name}
                  </button>
                );
              })}
            </div>
          </motion.div>
          </div>

        </motion.div>

      </div>

      {/* Subtle scroll cue */}
      <motion.button
        onClick={() => scrollTo("#portfolio")}
        aria-label="Scroll to portfolio"
        initial={{ opacity: 0 }}
        animate={{ opacity: waiting ? 0 : 1, y: [0, 8, 0] }}
        transition={{
          opacity: { duration: 0.6, delay: 0.9 },
          y: { duration: 1.8, repeat: Infinity, ease: "easeInOut" },
        }}
        className="absolute bottom-10 left-1/2 -translate-x-1/2 z-20 text-[#F4ECDC]/70 hover:text-[#F4ECDC] transition-colors"
      >
        <ChevronDown className="w-6 h-6" strokeWidth={2} />
      </motion.button>


      {/* Soft warm glow, upper right, keeps the dark field from going flat */}
      <div className="pointer-events-none absolute -top-10 right-[6%] w-80 h-80 rounded-full blur-3xl" style={{ background: "rgba(150,40,55,0.35)" }} />
      {/* Deeper grounding at the base anchors the composition */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#3d0a14] to-transparent" />
    </section>
  );
};

export default HeroSection;
