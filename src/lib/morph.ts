import { motionAllowed } from "@/lib/webgl";

// Helpers for the site's opening, the lawyer-to-creator morph (Opening.tsx).
// Its frames are rendered in Blender: design/3d/morph.py, then morph-export.sh.

/** The hero's field, which the opening shares so the two read as one place. */
export const HERO_BACKGROUND = "radial-gradient(125% 95% at 76% -8%, #6f1727 0%, #5C1220 50%, #470c17 100%)";
export const CREAM = "#F4ECDC";

export const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
export const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
export const smooth = (t: number) => t * t * (3 - 2 * t);

/** How far the opening has got. "skipped" and "landed" both let the hero ease in. */
export type OpeningStage = "loading" | "playing" | "flying" | "landed" | "skipped" | "done";

/** A smooth curve through [x, y] points that both only ever rise: no jolt where
 *  the pace changes, and it never overshoots (monotone cubic). */
export const through = (points: [number, number][], x: number) => {
  const last = points.length - 1;
  if (x <= points[0][0]) return points[0][1];
  if (x >= points[last][0]) return points[last][1];
  const slope = (i: number) => (points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]);
  const at = (i: number) => {
    if (i === 0 || i === last) return 0; // ease out of and into rest
    const a = slope(i - 1);
    const b = slope(i);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  let i = 0;
  while (x > points[i + 1][0]) i++;
  const w = points[i + 1][0] - points[i][0];
  const t = (x - points[i][0]) / w;
  return (
    points[i][1] * (1 + 2 * t) * (1 - t) ** 2 +
    at(i) * w * t * (1 - t) ** 2 +
    points[i + 1][1] * t * t * (3 - 2 * t) +
    at(i + 1) * w * t * t * (t - 1)
  );
};

/** A mask for a round pool of light that ends at `edge` px and fades over `soft`
 *  px, eased so no ring shows where the fade begins. `shade` gives its negative. */
export const lightMask = (x: number, y: number, edge: number, soft: number, shade = false) => {
  const alpha = (r: number) => {
    const lit = smooth(clamp01((edge - r) / soft));
    return (shade ? 1 - lit : lit).toFixed(3);
  };
  const stops = [`rgba(0,0,0,${alpha(0)}) 0px`];
  for (let k = 16; k >= 0; k--) {
    const r = edge - (soft * k) / 16;
    if (r > 0) stops.push(`rgba(0,0,0,${alpha(r)}) ${r.toFixed(1)}px`);
  }
  return `radial-gradient(circle at ${x}px ${y}px, ${stops.join(", ")})`;
};

/** Frame URLs in playing order, from an import.meta.glob result. */
export const frameUrls = (files: Record<string, string>) => Object.keys(files).sort().map((k) => files[k]);

/** Reduced motion or data saver: no morph. */
const wantsStill = () =>
  !motionAllowed() || !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;

export type Frames = (HTMLImageElement | undefined)[];

/** Downloads and decodes frames in the given order, a few at a time. */
export function loadFrames(list: string[], order: number[], onFrame: (loaded: number) => void) {
  const frames: Frames = new Array(list.length).fill(undefined);
  let live = true;
  let next = 0;
  let loaded = 0;
  const worker = async () => {
    while (live && next < order.length) {
      const i = order[next++];
      const img = new Image();
      img.fetchPriority = "high";
      img.src = list[i];
      try {
        await img.decode();
      } catch {
        continue; // a missing frame just means its neighbour shows
      }
      if (!live) return;
      frames[i] = img;
      onFrame(++loaded);
    }
  };
  for (let n = 0; n < 6; n++) void worker();
  return { frames, stop: () => void (live = false) };
}

/** Whether the opening plays now: once per visit, and never for links that go
 *  straight to a section. "?opening=on" replays it. */
const SEEN_KEY = "opening-seen";
export const openingPlays = (hash: string) => {
  const q = new URLSearchParams(window.location.search).get("opening");
  let seen = false;
  try {
    seen = sessionStorage.getItem(SEEN_KEY) === "1";
  } catch {
    // storage blocked: it simply plays again next time
  }
  return !hash && !wantsStill() && (q === "on" || !seen);
};
export const markOpeningSeen = () => {
  try {
    sessionStorage.setItem(SEEN_KEY, "1");
  } catch {
    // see above
  }
};
