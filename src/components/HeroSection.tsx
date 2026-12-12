import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";

import { Play, ChevronDown, ArrowRight, ArrowLeft } from "lucide-react";
import { trackClick } from "@/lib/analytics";
import BrandWatermark from "@/components/BrandWatermark";
import humePoster from "@/assets/thumbs/08-dark.jpg";
import evolvePoster from "@/assets/thumbs/30-dark.jpg";
import issaPoster from "@/assets/thumbs/34-dark.jpg";
import { r2 } from "@/lib/media";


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
      { label: "A", video: r2("hume-band2-hook3.mp4"), preview: r2("hume-band2-hook3-preview.mp4") },
      { label: "B", video: r2("hume-band2-hook1.mp4"), preview: r2("hume-band2-hook1-preview.mp4") },
      { label: "C", video: r2("hume-band2-hook2.mp4"), preview: r2("hume-band2-hook2-preview.mp4") },
      { label: "D", video: r2("hume-band2-hook4.mp4"), preview: r2("hume-band2-hook4-preview.mp4") },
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


const HeroSection = () => {
  const [playing, setPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [featIdx, setFeatIdx] = useState(0);
  const [hookIdx, setHookIdx] = useState(0);
  // Nothing plays on load: the poster shows until a hook is hovered or tapped,
  // then that hook loops silently.
  const [previewing, setPreviewing] = useState(false);
  // Respect reduced-motion: no silent preview loop, just the poster.
  const [loopOk, setLoopOk] = useState(true);
  useEffect(() => {
    setLoopOk(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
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
    if (touched || hovering || playing || previewing || !loopOk) return;
    const t = setInterval(() => {
      setFeatIdx((i) => (i + 1) % FEATURED.length);
      setHookIdx(0);
    }, 6000);
    return () => clearInterval(t);
  }, [touched, hovering, playing, previewing, loopOk]);

  const playFull = () => requestAnimationFrame(() => videoRef.current?.play().catch(() => {}));
  const pickFeat = (i: number) => {
    setTouched(true);
    if (i === featIdx) return;
    trackClick(`Featured: ${FEATURED[i].name}`, "hero");
    setFeatIdx(i);
    setHookIdx(0);
    setPreviewing(false);
    if (playing) playFull();
  };
  const pickHook = (i: number) => {
    setTouched(true);
    setHookIdx(i);
    if (playing) playFull();
    else setPreviewing(true);
  };

  const scrollTo = (id: string) =>
    document.querySelector(id)?.scrollIntoView({ behavior: "smooth" });

  const handlePlay = () => {
    trackClick(`Watch: ${feat.name} hook ${hook.label}`, "hero");
    setTouched(true);
    setPlaying(true);
    // allow the element to mount/controls to show, then play
    requestAnimationFrame(() => videoRef.current?.play().catch(() => {}));
  };

  return (
    <section
      id="hero"
      // Any click or tap anywhere in the hero (arrow, tabs, hooks, video,
      // buttons) stops the rotation for good.
      onPointerDownCapture={() => setTouched(true)}
      className="relative min-h-screen overflow-hidden"
      style={{ background: "radial-gradient(125% 95% at 76% -8%, #6f1727 0%, #5C1220 50%, #470c17 100%)" }}
    >
      <BrandWatermark />
      {/* Explicit grid placement (rather than source order) so mobile can slot
          the video between the headline and the rest of the copy, while desktop
          keeps all the text stacked in column 1 with the video beside it. */}
      <div className="container relative z-10 grid grid-cols-1 lg:grid-cols-2 lg:grid-rows-[auto_auto] items-center gap-y-6 gap-x-10 lg:gap-x-8 lg:gap-y-3 pt-20 pb-16 lg:py-24 min-h-screen">
        {/* Headline cluster — script name, small-caps credential kicker with
            lead-rule, then the single full-size serif headline. Above the video
            on mobile; top of column 1 on desktop. */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
          className="order-1 lg:col-start-1 lg:row-start-1 lg:self-end text-center lg:text-left lg:pl-8 xl:pl-16"
        >
          <p id="hero-name" className="font-script text-3xl sm:text-4xl leading-none mb-3" style={{ color: "#F2B8B5" }}>
            Jess Cousin
          </p>
          <p className="flex items-center gap-2.5 justify-center lg:justify-start mb-3">
            <span aria-hidden="true" className="inline-block w-6 h-[2px]" style={{ background: "#F4ECDC" }} />
            <span className="font-body text-xs sm:text-sm font-bold uppercase tracking-[0.16em] sm:tracking-[0.28em]" style={{ color: "#F4ECDC" }}>
              UGC creator · former lawyer
            </span>
            {/* Trailing rule balances the centred kicker on mobile; desktop is
                left-aligned so it keeps the single leading rule only. */}
            <span aria-hidden="true" className="inline-block w-6 h-[2px] lg:hidden" style={{ background: "#F4ECDC" }} />
          </p>
          {/* Headline lifts off the field: a near-black soft drop shadow plus a
              nudge from the shared cream to near-white ivory. The two payoff
              phrases take a blush pink — the oxblood family lightened — so the
              promise a brand cares about carries the emphasis. */}
          <h1
            className="font-heading text-[1.85rem] sm:text-[2.25rem] lg:text-[clamp(2.1rem,2.9vw,2.55rem)] leading-[1.2] tracking-[0.005em] mb-2.5 [text-wrap:balance] lg:[text-wrap:wrap] lg:whitespace-nowrap lg:-mr-40"
            style={{
              color: "#FFFAF0",
              textShadow: "0 2px 18px rgba(20,4,8,0.55)",
            }}
          >
            Every purchase has <span style={{ color: "#F2B8B5" }}>a&nbsp;reason</span>
            <br className="hidden lg:inline" /> behind it and <span style={{ color: "#F2B8B5" }}>a&nbsp;doubt</span>
            <br className="hidden lg:inline" /> standing in the&nbsp;way.
          </h1>
          <p className="font-body text-base sm:text-lg font-medium" style={{ color: "rgba(244,236,220,0.88)" }}>
            I find both, then build the video around&nbsp;them.
          </p>
        </motion.div>

        {/* Rest of the copy — below the video on mobile, continues column 1 on desktop */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.15 }}
          className="order-3 lg:col-start-1 lg:row-start-2 lg:self-start text-center lg:text-left flex flex-col lg:pl-8 xl:pl-16"
        >
          <div className="w-12 h-[3px] rounded-full mx-auto lg:mx-0" style={{ background: "#F4ECDC" }} />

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
            className="relative max-w-md mx-auto lg:mx-0 mt-1 pl-6 text-left"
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
                    className="h-1.5 rounded-full transition-all"
                    style={{
                      width: i === featIdx ? 26 : 6,
                      background: i === featIdx ? "#F2B8B5" : "rgba(244,236,220,0.35)",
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
            <motion.div key={feat.name} className="flex-1" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}>
              <blockquote className="font-body italic text-xs leading-relaxed" style={{ color: "rgba(244,236,220,0.85)" }}>
                {feat.review.quote}
              </blockquote>
              <figcaption className="mt-2 font-body text-xs not-italic" style={{ color: "rgba(244,236,220,0.6)" }}>
                <span className="font-semibold" style={{ color: "rgba(244,236,220,0.9)" }}>{feat.review.name}</span> · {feat.review.role}
              </figcaption>
            </motion.div>
            {/* Next client: switches the review and the video beside it */}
            <button
              type="button"
              onClick={() => pickFeat((featIdx + 1) % FEATURED.length)}
              aria-label="Next client review and video"
              className="shrink-0 w-10 h-10 rounded-full flex items-center justify-center transition-colors hover:bg-[#F2B8B5]"
              style={{ background: "#F4ECDC", color: "#5C1220" }}
            >
              <ArrowRight className="w-4 h-4" />
            </button>
            </div>
          </figure>

        </motion.div>

        {/* Visuals: dominant phone (video) in front, smaller still behind */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.7, delay: 0.2 }}
          className="order-2 lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:self-center relative flex flex-col items-center justify-center"
        >
          <div className="relative">
          {/* Back cards: the other two featured videos fan out behind the
              front phone, one each side. Clicking one brings it to the front. */}
          {[
            { f: prev, idx: prevIdx, side: "left" as const },
            { f: next, idx: nextIdx, side: "right" as const },
          ].map(({ f, idx, side }) => (
          <div
            key={side}
            className={`hidden sm:block absolute top-1/2 -translate-y-1/2 w-[160px] lg:w-[185px] z-0 ${
              side === "right"
                ? "right-0 translate-x-[68%] lg:translate-x-[76%]"
                : "left-0 -translate-x-[68%] lg:-translate-x-[76%]"
            }`}
          >
          <motion.button
            key={`back-${side}-${f.name}`}
            type="button"
            onClick={() => pickFeat(idx)}
            aria-label={`Show the ${f.name} video`}
            initial={{ opacity: 0, x: side === "right" ? -40 : 40, rotate: 0 }}
            animate={{ opacity: 1, x: 0, rotate: side === "right" ? 6 : -6 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="group/back relative block w-full aspect-[9/19] rounded-[1.8rem] overflow-hidden shadow-[0_30px_60px_-24px_rgba(0,0,0,0.7)] ring-1 ring-[#F4ECDC]/15"
          >
            <img
              src={f.poster}
              alt=""
              className="w-full h-full object-cover brightness-[0.62] transition-[filter] duration-300 group-hover/back:brightness-90"
            />
            <span className={`absolute bottom-4 ${side === "right" ? "right-2.5" : "left-2.5"} inline-flex items-center gap-1 font-body text-[0.65rem] font-medium text-[#F4ECDC]/90 bg-[#2E1419]/45 backdrop-blur-sm px-2.5 py-1 rounded-full transition-colors group-hover/back:bg-[#2E1419]/70`}>
              {side === "left" && <ArrowLeft className="w-3 h-3" />}
              {f.name}
              {side === "right" && <ArrowRight className="w-3 h-3" />}
            </span>
          </motion.button>
          </div>
          ))}

          {/* Frameless video — no heavy bezel; soft shadow grounds it */}
          <div
            className="relative w-[210px] sm:w-[250px] lg:w-[270px] aspect-[9/19] rounded-[2rem] overflow-hidden shadow-[0_42px_72px_-24px_rgba(0,0,0,0.62)] ring-1 ring-[#F4ECDC]/15 shrink-0 z-10 bg-[#2E1419]"
            onMouseEnter={() => setHovering(true)}
            onMouseLeave={() => setHovering(false)}
          >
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
                  {loopOk && previewing && (
                    <video
                      key={hook.preview}
                      src={hook.preview}
                      muted
                      loop
                      autoPlay
                      playsInline
                      aria-hidden="true"
                      className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                    />
                  )}
                  {/* play affordance */}
                  <button
                    onClick={handlePlay}
                    aria-label={`Watch ${feat.name}, hook ${hook.label}, with sound`}
                    className="absolute inset-0 flex flex-col items-center justify-center gap-3 group"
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
                className={`absolute left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 rounded-full pl-2.5 pr-1 py-1 ${playing ? "top-2.5" : "top-[calc(50%+4.25rem)]"}`}
                style={{ background: "rgba(46,20,25,0.55)", backdropFilter: "blur(6px)" }}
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
          </div>
          </div>

          {/* Featured picker: choose the video, then the hook */}
          <div className="relative z-20 mt-5 flex flex-col items-center gap-2.5">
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
                    className={`font-body text-xs py-1 border-b-[1.5px] transition-colors ${on ? "font-semibold" : "font-medium hover:!text-[#F4ECDC]"}`}
                    style={
                      on
                        ? { color: "#F4ECDC", borderColor: "#F2B8B5" }
                        : { color: "rgba(244,236,220,0.5)", borderColor: "transparent" }
                    }
                  >
                    {f.name}
                  </button>
                );
              })}
            </div>
          </div>

        </motion.div>

      </div>

      {/* Subtle scroll cue */}
      <motion.button
        onClick={() => scrollTo("#portfolio")}
        aria-label="Scroll to portfolio"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, y: [0, 8, 0] }}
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
