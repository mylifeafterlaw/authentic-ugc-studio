import { useEffect, useRef } from "react";
import MorphStage, { type MorphHandle } from "@/components/MorphStage";
import { clamp01, frameUrls, HERO_BACKGROUND, lightMask, loadFrames, markOpeningSeen, smooth, span, through, type OpeningStage } from "@/lib/morph";
import standUrl from "@/assets/morph/opening-stand.webp";
import phoneUrl from "@/assets/morph/opening-phone.webp";
import firstUrl from "@/assets/morph/opening-first.webp";
import passUrl from "@/assets/morph/lawyer-pass.webp";

// The site's opening: the lawyer-to-creator morph plays by itself over the hero.
// Its phone films the hero's first video; then the light goes down, and the
// phone and the line glide into the hero's phone and headline, still playing.
// Any scroll, tap or key skips it, and it never keeps a slow connection waiting.

const FRAMES = frameUrls(import.meta.glob<string>("@/assets/morph/o/*.webp", { eager: true, query: "?url", import: "default" }));
const LAST = FRAMES.length - 1;
// Every fourth frame, then every second, then the rest: the first half is
// enough to play, and the others fill in on the way.
const ORDER = [0, LAST];
for (const step of [4, 2, 1]) for (let i = 0; i <= LAST; i += step) if (!ORDER.includes(i)) ORDER.push(i);
const ENOUGH = Math.ceil(FRAMES.length / 2) + 1;

// The pace, in ms: which moment of the render (see morph.py) shows when.
const ENTER = 550; // the first line and the scales fade in together
const PACE: [number, number][] = [
  [0, 0], // the scales settle while the first line is read
  [1150, 0.2],
  [2300, 0.755], // scales to phone
  [2550, 0.855], // two flickers, then a warm glow
  [2610, 0.858], // the shortest of beats
  [3000, 1], // full light, and the screen wakes
];
const BLOOM = [2600, 3180]; // the light spreads over the page
const LINE = [2740, 3240];
const LIVE = [2740, 3160]; // the screen lights up, with the video already playing on it
const FINDER = [3120, 3360]; // then the camera's REC badge and corners
const PLAY = 3860; // the line has been read
const FLY = 950; // into the hero
const REVEAL = 0.86; // this far into the flight, the rest of the hero starts to ease in
const LAND = 260; // cross-fade onto the hero's own phone
const SETTLE = 2300; // the clip has ended and the hero is still before the page below loads
const FADE = 320; // when skipped
const PATIENCE = 3200; // longest wait for the pictures before giving up

// The first time a browser draws a new kind of thing (a mask, a glow, a blur)
// its graphics chip stops for about a tenth of a second to get ready, which
// showed as stutters on a first visit. So before anything moves, these moments
// of the film, then of the flight, are drawn once behind a plain cover.
const REHEARSE = [300, 1890, 2800];
const REHEARSE_FLIGHT = [0.3, 0.3, 0.7, 0.7]; // repeated, as a busy chip skips pictures
const REHEARSE_BY = 1500; // starts by now (ms), or the opening goes on without it
const SETTLE_FRAMES = 3; // lets the graphics chip catch up before the cover lifts
const REHEARSE_FOR = 2000; // longest it may take (ms), on slow computers

const glide = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

// The ring light's brightness at a moment of the render, as in morph.py.
const glowAt = (p: number) =>
  Math.max(
    0.26 * smooth(span(p, 0.8, 0.85)) + 0.74 * smooth(span(p, 0.86, 0.93)),
    0.16 * Math.max(0, 1 - Math.abs(p - 0.768) / 0.011),
    0.24 * Math.max(0, 1 - Math.abs(p - 0.79) / 0.011),
  );

// Where the phone's screen sits in the last frame, as shares of the picture,
// and how far its frame reaches beyond it (printed by morph-export.sh).
const SCREEN = { x: 0.4004, y: 0.1402, w: 0.1992, h: 0.4205 };
const RIM = { x: 0.0368, y: 0.0175 }; // shares of the screen's width and height

// Each phrase's colour in the light, and in the dark once it has passed.
const LINES = [
  { text: "Now I make", ink: [46, 31, 36], pale: [255, 250, 240] },
  { text: "the case", ink: [92, 18, 32], pale: [242, 184, 181] },
  { text: "for your product.", ink: [46, 31, 36], pale: [255, 250, 240] },
];

type Props = { onStage: (stage: OpeningStage) => void };

const Opening = ({ onStage }: Props) => {
  const root = useRef<HTMLDivElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const morph = useRef<MorphHandle>(null);
  const flyer = useRef<HTMLDivElement>(null);
  const shell = useRef<HTMLImageElement>(null);
  const screen = useRef<HTMLCanvasElement>(null);
  const finder = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLParagraphElement>(null);
  const cover = useRef<HTMLDivElement>(null);
  const tell = useRef(onStage);
  tell.current = onStage;

  useEffect(() => {
    markOpeningSeen();
    let phase: "load" | "play" | "fly" | "land" | "fade" = "load";
    let clock = 0; // ms into this phase
    let last = performance.now();
    let lastGap = 16;
    let step = 0; // place in the rehearsal
    let rehearsed = false;
    let curtain = 0; // when the rehearsal began
    let title: HTMLElement | null = null;
    // The first line shows at once, in front of the cover, so there is something
    // to read during the rehearsal. The real one takes over from this copy once the scales are in.
    const showTitle = () => {
      const from = morph.current!.firstLine();
      const box = from.getBoundingClientRect();
      title = from.cloneNode(true) as HTMLElement;
      title.className = "pointer-events-none absolute z-40 text-center font-heading lg:text-left";
      title.setAttribute("aria-hidden", "true");
      Object.assign(title.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, opacity: "1", transform: "none" });
      root.current!.append(title);
      title.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: "ease-out" });
    };
    const begun = last;
    let raf = 0;
    let loaded = 0;
    let start: DOMRect | null = null;
    let texts: { box: DOMRect; size: number; letters: { el: HTMLElement; x: number; y: number }[] }[] = [];
    let filming = false;
    let revealed = false;
    let entered = 0; // ms since the first line and the scales could show
    let fonts = false; // never shows the line in a stand-in font
    const font = '40px "DM Serif Display"';
    const picture = (src: string) => Object.assign(new Image(), { src });
    void Promise.race([
      Promise.all([document.fonts.load(font), document.fonts.load(`italic ${font}`), picture(passUrl).decode()]).catch(() => {}),
      new Promise((r) => setTimeout(r, 1500)),
    ]).then(() => (fonts = true));
    const loader = loadFrames(FRAMES, ORDER, (n) => (loaded = n));
    const stand = picture(standUrl);
    const first = picture(firstUrl);
    const ready = (img: HTMLImageElement | null) => !!img?.complete && img.naturalWidth > 0;

    // The hero's own phone and headline stay hidden until these land on them.
    const heroPhone = document.querySelector<HTMLElement>("[data-hero-phone]");
    const heroLine = document.querySelector<HTMLElement>("[data-hero-line]");
    const heroTexts = heroLine ? [...heroLine.querySelectorAll<HTMLElement>("[data-phrase]")] : [];
    const heroShown = (on: boolean) => {
      for (const el of [heroPhone, heroLine]) if (el) el.style.opacity = on ? "" : "0";
    };
    heroShown(false);
    const video = () => heroPhone?.querySelector("video") ?? null;

    const go = (next: typeof phase) => {
      phase = next;
      clock = 0;
      if (next === "play") tell.current("playing");
      if (next === "fly") tell.current("flying");
      if (next === "fade") {
        if (step && !rehearsed) tidy();
        heroShown(true);
        tell.current("skipped");
      }
    };

    const place = (x: number, y: number, w: number, h: number, radius: number, turn = 0) => {
      const f = flyer.current!;
      f.style.width = `${w}px`;
      f.style.height = `${h}px`;
      f.style.transform = `translate(${x}px, ${y}px) rotate(${turn}deg)`;
      f.style.fontSize = `${w / 20}px`;
      screen.current!.style.borderRadius = `${radius}px`;
      // The hero's video, live: one film from the ring light to the hero.
      const v = video();
      const src = v && v.readyState >= 2 ? v : ready(first) ? first : null;
      const c = screen.current!;
      const g = c.getContext("2d");
      if (!src || !g) return;
      const sw = "videoWidth" in src ? src.videoWidth : src.naturalWidth;
      const sh = "videoHeight" in src ? src.videoHeight : src.naturalHeight;
      const crop = (sh * c.width) / c.height;
      g.drawImage(src, (sw - crop) / 2, 0, crop, sh, 0, 0, c.width, c.height);
    };
    const onStand = () => {
      const b = morph.current!.box();
      return new DOMRect(b.left + b.width * SCREEN.x, b.top + b.height * SCREEN.y, b.width * SCREEN.w, b.height * SCREEN.h);
    };

    // The film at a moment `t` ms in, with the first line and scales `shown` ms ago.
    const film = (t: number, shown: number, since: number) => {
      const at = through(PACE, t);
      morph.current!.paint(
        {
          enter: smooth(clamp01(shown / ENTER)),
          since,
          at,
          glow: glowAt(at),
          bloom: 1 - (1 - span(t, BLOOM[0], BLOOM[1])) ** 2,
          lawOut: smooth(span(at, 0.5, 0.7)),
          adsIn: span(t, LINE[0], LINE[1]),
        },
        loader.frames,
      );
    };
    // The phone's screen lighting up on its stand.
    const lightUp = (t: number) => {
      const r = onStand();
      place(r.x, r.y, r.width, r.height, r.width * 0.115);
      flyer.current!.style.visibility = "visible";
      screen.current!.style.opacity = String(smooth(span(t, LIVE[0], LIVE[1])));
      finder.current!.style.opacity = String(smooth(span(t, FINDER[0], FINDER[1])));
    };
    // Swaps the phone and the line for copies that can fly.
    const liftOff = () => {
      const m = morph.current!;
      start = onStand();
      m.show(stand);
      shell.current!.style.visibility = "visible";
      texts = m.phrases().map((el, i) => {
        const box = el.getBoundingClientRect();
        const size = parseFloat(getComputedStyle(el).fontSize);
        const copy = line.current!.children[i] as HTMLElement;
        copy.style.fontSize = `${size}px`;
        const letters = ([...copy.children] as HTMLElement[]).map((l) => ({ el: l, x: l.offsetLeft + l.offsetWidth / 2, y: l.offsetTop + l.offsetHeight / 2 }));
        el.style.visibility = "hidden";
        return { box, size, letters };
      });
      line.current!.style.visibility = "visible";
    };

    // The phone and the line, `t` of the way (0-1) from the ring light to the hero.
    const fly = (t: number) => {
      if (!start || !heroPhone) return;
      // Read the hero every frame, so all of it lands right after a resize.
      const to = heroPhone.getBoundingClientRect();
      const e = glide(t);
      const mix = (a: number, b: number, by = e) => a + (b - a) * by;
      const w = mix(start.width, to.width);
      const h = mix(start.height, to.height);
      const x = mix(start.left, to.left);
      const y = mix(start.top, to.top) - Math.sin(Math.PI * e) * 22;
      place(x, y, w, h, mix(start.width * 0.115, (32 * to.width) / heroPhone.offsetWidth), Math.sin(Math.PI * e) * -2.2);
      finder.current!.style.opacity = String(1 - span(t, 0.12, 0.4));
      // Its metal rim slims away as it lands, into the hero phone's own edge.
      const rim = 1 - smooth(span(t, 0.3, 0.85));
      const s = shell.current!.style;
      s.left = `${-RIM.x * rim * 100}%`;
      s.top = `${-RIM.y * rim * 100}%`;
      s.width = `${(1 + 2 * RIM.x * rim) * 100}%`;
      s.height = `${(1 + 2 * RIM.y * rim) * 100}%`;
      const edge = smooth(span(t, 0.35, 0.8)) * (w / heroPhone.offsetWidth);
      morph.current!.fade(1 - smooth(span(t, 0.12, 0.5))); // the ring goes out before its glow
      screen.current!.style.boxShadow = `0 0 0 ${5 * edge}px #150b0d, 0 0 0 ${6.5 * edge}px #c9a184, 0 ${42 * e}px ${72 * e}px -24px rgba(0,0,0,${0.62 * e})`;

      // The light goes down: it draws back to the phone, softly, and is gone.
      const cx = x + w / 2;
      const cy = y + h / 2;
      const reach = Math.hypot(Math.max(cx, window.innerWidth - cx), Math.max(cy, window.innerHeight - cy));
      const soft = reach * 0.75;
      const pool = (reach + soft) * (1 - smooth(span(t, 0, 0.86)));
      scene.current!.style.maskImage = lightMask(cx, cy, pool, soft);

      // The line shrinks into the headline. The first phrase leads and the others
      // keep their place beside it: "the case" steps out to its right and rises
      // level, and the last phrase closes up behind it, so it stays one sentence.
      const early = glide(clamp01(t / 0.7));
      const late = glide(clamp01((t - 0.18) / 0.72));
      const close = glide(clamp01((t - 0.14) / 0.74));
      const ends = heroTexts.map((el) => el.getBoundingClientRect());
      const [a, b] = [texts[0].box, ends[0]];
      const right = mix(a.right, b.right, early);
      const middle = (r: DOMRect) => r.top + r.height / 2;
      const level = mix(middle(a), middle(b));
      const shade = pool - soft * 0.52; // how far from the phone the words are still in the light
      const most = Math.max(texts[1].box.right, ends[1].right);
      heroTexts.forEach((el, i) => {
        const [from, end] = [texts[i].box, ends[i]];
        const up = [e, late, close][i];
        const scale = mix(1, parseFloat(getComputedStyle(el).fontSize) / texts[i].size, early);
        const beside = right + mix(from.left - a.right, end.left - b.right, early);
        const inside = mix(most, end.right, early) - from.width * scale; // never past where it ends up
        const tx = i === 1 ? Math.min(beside, inside) : mix(from.left, end.left, early);
        const ty = level + mix(middle(from) - middle(a), middle(end) - middle(b), up) - (from.height * scale) / 2;
        const c = line.current!.children[i] as HTMLElement;
        c.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
        // Each letter turns pale as the light leaves it. (One gradient over the
        // text would do the same, but stalls the flight while it is set up.)
        for (const { el: letter, x: lx, y: ly } of texts[i].letters) {
          const far = Math.hypot(tx + lx * scale - cx, ty + ly * scale - cy);
          const dark = smooth(clamp01((shade - far) / (soft * 0.035) + 0.5));
          letter.style.color = `rgb(${LINES[i].pale.map((v, k) => Math.round(v + (LINES[i].ink[k] - v) * dark)).join(",")})`;
        }
      });
    };

    // One picture of the rehearsal per call; true once it is over.
    const buttons = () => [...(heroPhone?.querySelectorAll<HTMLElement>("[data-hero-controls]") ?? [])];
    let easing: { el: HTMLElement; was: string; hint: string }[] = [];
    const tidy = () => {
      // Puts everything back in its place.
      heroShown(false);
      const v = video();
      if (v) Object.assign(v.style, { filter: "", opacity: "" });
      for (const { el, was, hint } of easing) Object.assign(el.style, { opacity: "0.001", transform: was, willChange: hint });
      for (const b of buttons()) Object.assign(b.style, { transition: "", opacity: "" });
      for (const el of morph.current!.phrases()) el.style.visibility = "";
      morph.current!.fade(1);
      scene.current!.style.maskImage = "";
      for (const el of [flyer, shell, line]) el.current!.style.visibility = "";
      finder.current!.style.opacity = "0";
      Object.assign(shell.current!.style, { left: `${-RIM.x * 100}%`, top: `${-RIM.y * 100}%`, width: `${(1 + 2 * RIM.x) * 100}%`, height: `${(1 + 2 * RIM.y) * 100}%` });
      screen.current!.style.boxShadow = "";
      start = null;
      texts = [];
    };
    const rehearse = () => {
      const i = step++;
      const j = i - REHEARSE.length;
      if (j < 0) {
        const t = REHEARSE[i];
        film(t, i === 0 ? ENTER / 2 : ENTER, 100);
        if (t > LIVE[0]) lightUp(t);
        return false;
      }
      if (j < REHEARSE_FLIGHT.length) {
        if (heroTexts.length !== 3 || !heroPhone) return false;
        if (j === 0) liftOff();
        fly(REHEARSE_FLIGHT[j]);
        // What the hero's phone does once the clip has ended.
        heroShown(true);
        const v = video();
        if (v) Object.assign(v.style, { filter: "blur(14px)", opacity: "0.5" });
        for (const b of buttons()) Object.assign(b.style, { transition: "none", opacity: "0.5" });
        // And the rest of the hero, easing in around it.
        if (j === 0) easing = [...document.querySelectorAll<HTMLElement>("#hero [style*='opacity: 0.001']")].map((el) => ({ el, was: el.style.transform, hint: el.style.willChange }));
        const resting = j >= REHEARSE_FLIGHT.length / 2;
        for (const { el, was, hint } of easing)
          Object.assign(el.style, resting ? { opacity: "1", transform: "rotate(6deg)", willChange: "auto" } : { opacity: "0.5", transform: `${was === "none" ? "" : was} rotate(3deg)`, willChange: hint });
        return false;
      }
      if (j === REHEARSE_FLIGHT.length) {
        tidy();
      }
      film(0, 0, 0);
      return j >= REHEARSE_FLIGHT.length + SETTLE_FRAMES;
    };

    const tick = (now: number) => {
      // A hidden tab or a stall pauses it instead of jumping ahead.
      const gap = now - last;
      const dt = gap > 70 && lastGap < 50 ? 17 : Math.min(100, gap);
      last = now;
      lastGap = gap;
      clock += dt;
      const m = morph.current!;
      if (phase === "load" && !rehearsed) {
        if (fonts && !title) showTitle();
        const set = fonts && title && loader.frames[0] && loader.frames[LAST] && ready(stand) && ready(first) && ready(shell.current);
        if (step || set) {
          if (!step) curtain = now;
          else if (now - curtain > REHEARSE_FOR) step = Math.max(step, REHEARSE.length + REHEARSE_FLIGHT.length);
          rehearsed = rehearse();
        } else if (now - begun > REHEARSE_BY) rehearsed = true;
        else film(0, 0, 0);
        if (rehearsed) {
          cover.current!.style.display = "none";
          if (title) m.firstLine().style.visibility = "hidden"; // or the two would look bold together
        }
        raf = requestAnimationFrame(tick);
        return;
      }

      if (phase === "load" || phase === "play") {
        const t = phase === "load" ? 0 : clock;
        if (fonts && loader.frames[0]) entered += dt;
        film(t, entered, phase === "load" ? entered : entered + clock);
        if (title && entered >= ENTER) {
          m.firstLine().style.visibility = "";
          title.remove();
          title = null;
        }
        if (phase === "load") {
          // Start once the rest should arrive before it is needed.
          const left = ((ENOUGH - loaded) * (now - begun)) / Math.max(1, loaded);
          const enough = loaded >= ENOUGH || (loaded >= ENOUGH / 2 && left < PLAY * 0.45);
          if (enough && entered > ENTER * 0.7) go("play");
          else if ((now - begun > PATIENCE && !enough) || (now - begun > PATIENCE / 2 && loaded < 3)) go("fade");
        } else {
          // The render's screen stays off: the video itself lights it, so no still
          // picture has to be swapped for a moving one.
          if (t > LIVE[0]) {
            if (!filming) {
              filming = true;
              const v = video();
              if (v) v.muted = true; // or browsers refuse to start it
              void v?.play().catch(() => {});
              // Unpack the flight's pictures now, or it would stutter as it lifts off.
              void stand.decode().catch(() => {});
              if (ready(shell.current)) shell.current!.style.visibility = "visible";
            }
            lightUp(t);
          }
          if (clock > PLAY) {
            if (heroPhone && heroTexts.length === 3 && ready(stand) && ready(shell.current)) {
              liftOff();
              go("fly");
            } else go("fade");
          }
        }
      }
      if ((phase === "fly" || phase === "land") && start && heroPhone) {
        const t = phase === "land" ? 1 : clamp01(clock / FLY);
        fly(t);
        if (!revealed && t >= REVEAL) {
          revealed = true;
          tell.current("landed");
        }
        if (phase === "fly" && t === 1) {
          scene.current!.style.visibility = "hidden";
          line.current!.style.visibility = "hidden";
          heroShown(true);
          root.current!.style.pointerEvents = "none";
          go("land");
        } else if (phase === "land") {
          flyer.current!.style.opacity = String(1 - clamp01(clock / LAND));
          if (clock >= SETTLE) return tell.current("done");
        }
      }
      if (phase === "fade") {
        root.current!.style.opacity = String(1 - clamp01(clock / FADE));
        if (clock >= FADE) return tell.current("done");
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    // Before it lands, any of these skips it; just after, they bring in the
    // rest of the page at once.
    const skip = () => {
      if (phase === "load" || phase === "play") go("fade");
      else if (phase === "land") clock = SETTLE;
    };
    // The page underneath stays put until the opening has gone.
    const block = (e: Event) => {
      if (phase !== "land") e.preventDefault();
      skip();
    };
    const key = (e: KeyboardEvent) => {
      if (!["Shift", "Control", "Alt", "Meta"].includes(e.key)) skip();
    };
    window.addEventListener("wheel", block, { passive: false });
    window.addEventListener("touchmove", block, { passive: false });
    window.addEventListener("pointerup", skip);
    window.addEventListener("keydown", key);
    return () => {
      cancelAnimationFrame(raf);
      loader.stop();
      heroShown(true);
      window.removeEventListener("wheel", block);
      window.removeEventListener("touchmove", block);
      window.removeEventListener("pointerup", skip);
      window.removeEventListener("keydown", key);
    };
  }, []);

  return (
    <div ref={root} className="fixed inset-0 z-[60] overflow-hidden">
      <div ref={scene} className="absolute inset-0">
        <MorphStage ref={morph} />
        <button
          type="button"
          className="absolute bottom-4 right-4 z-20 rounded-full bg-[#5C1220]/85 px-4 py-2 font-body text-xs font-medium text-[#F4ECDC] ring-1 ring-[#F4ECDC]/25 lg:bottom-6 lg:right-8"
        >
          Skip
        </button>
      </div>
      <p ref={line} className="pointer-events-none invisible absolute left-0 top-0 font-heading" aria-hidden>
        {LINES.map(({ text }, i) => (
          <span key={text} className={`absolute left-0 top-0 origin-top-left whitespace-nowrap leading-[normal] ${i === 1 ? "italic" : ""}`}>
            {[...text].map((letter, k) => (
              <span key={k}>{letter}</span>
            ))}
          </span>
        ))}
      </p>
      <div ref={flyer} className="pointer-events-none invisible absolute left-0 top-0" aria-hidden>
        <img
          ref={shell}
          src={phoneUrl}
          alt=""
          className="invisible absolute max-w-none"
          style={{ left: `${-RIM.x * 100}%`, top: `${-RIM.y * 100}%`, width: `${(1 + 2 * RIM.x) * 100}%`, height: `${(1 + 2 * RIM.y) * 100}%` }}
        />
        <canvas ref={screen} width={455} height={960} className="absolute inset-0 h-full w-full" />
        {/* The camera's viewfinder: sized in em, which follows the phone's width. */}
        <div ref={finder} className="absolute inset-0 opacity-0">
          <span className="absolute left-1/2 top-[3.6em] flex -translate-x-1/2 items-center rounded-full bg-[#C4242E] px-[0.8em] py-[0.35em]">
            <span className="mr-[0.4em] h-[0.75em] w-[0.75em] animate-pulse rounded-full bg-white" />
            <span className="font-body text-[1.25em] font-bold leading-none tracking-[0.08em] text-white">REC</span>
          </span>
          {["left-0 top-0 border-l border-t", "right-0 top-0 border-r border-t", "bottom-0 left-0 border-b border-l", "bottom-0 right-0 border-b border-r"].map((c) => (
            <span key={c} className="absolute inset-x-[3em] bottom-[8em] top-[8em]">
              <span className={`absolute h-[2.6em] w-[2.6em] border-white/80 ${c}`} />
            </span>
          ))}
        </div>
      </div>
      {/* Hides the rehearsal. Not quite solid, or the browser would skip what is behind it. */}
      <div ref={cover} className="absolute inset-0 z-30" style={{ background: HERO_BACKGROUND, opacity: 0.999 }} aria-hidden />
    </div>
  );
};

export default Opening;
