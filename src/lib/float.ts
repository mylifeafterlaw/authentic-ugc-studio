// The hero phones' gentle float, worked out from the clock alone, so the flat
// cards and the 3D phones that take over from them are always at the same point.

/** How far phone `i` floats, in the 3D scene's units. */
export const floatAt = (i: number, late = 0) => Math.sin((performance.now() / 1000) * 0.9 + i * 2.1 - late) * 0.03;

// The 3D phones ease after the float, which makes them a touch late and smaller.
const LATE = 0.343;
const SOFTER = 0.94;
export const easedFloatAt = (i: number) => floatAt(i, LATE) * SOFTER;

/** Card pixels per scene unit: the 1.9-unit screen is 570 px tall. */
export const FLOAT_PX = 300;
