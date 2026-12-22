// Shared gate for the site's 3D pieces (hero phones, wax seal).

// Real (GPU) WebGL only: failIfMajorPerformanceCaveat refuses software
// rendering (e.g. Windows' Basic Render Driver), where 3D runs at a few frames
// a second and drags the whole page. Those visitors get the flat versions.
export const hasFastWebGL = () => {
  try {
    const c = document.createElement("canvas");
    const opts = { failIfMajorPerformanceCaveat: true };
    return !!(c.getContext("webgl2", opts) || c.getContext("webgl", opts));
  } catch {
    return false;
  }
};

// Set when a 3D piece turned out too slow on this browser, so the rest of the
// visit goes straight to the flat versions.
const SLOW_KEY = "site3d-slow";
export const markSlow3D = () => sessionStorage.setItem(SLOW_KEY, "1");

// "?3d=force" skips the checks (for testing on machines without a GPU).
export const force3D = () => new URLSearchParams(window.location.search).get("3d") === "force";

export const motionAllowed = () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Whether this visit should get 3D at all (width rules are up to each piece). */
export const can3D = () => force3D() || (motionAllowed() && hasFastWebGL() && sessionStorage.getItem(SLOW_KEY) !== "1");
