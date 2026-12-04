/**
 * The tab bar's switch, frame by frame, as measured from Edward's screen recording of iOS 26's
 * Clock app (3 Dec, 60fps, 1320x2868). One sample per frame, starting at the frame before the
 * tap shows (rest). Between samples it's straight-line.
 *
 * What the recording shows, in order:
 * 1. The grey selection pill lifts into a clear lens: its fill is gone within 2 frames, a bright
 *    rim comes in, and it grows taller than the bar (up to 1.46x the pill's height, centred on the
 *    bar, so it stands out above and below) while getting slightly narrower (0.92x).
 * 2. The lens slides to the new tab: fast at first, easing out, there in 11 frames (183ms).
 *    The selected colour shows only inside the lens, so icons change colour as it passes.
 * 3. The bar itself stretches while the lens moves: 2.3% wider, 1.6% taller, then back.
 * 4. The lens drops back to the pill's size (4 frames), its rim fading first.
 * 5. The grey fill fades back in (8 frames). The whole thing is 24 frames, 400ms.
 * Throughout, the lens magnifies what's in it (the tab's icon and label too), and at its edges
 * bends them round, as glass does.
 * In the recording the new screen shows from frame 11, as the lens arrives. Here it shows on the
 * tap, before the lens moves: rendering it holds the main thread, which draws the lens.
 */

const FRAME = 1000 / 60;

/** How far along the slide is: 0 at the old tab, 1 at the new one. */
const POS = [0, 0, 0.13, 0.27, 0.38, 0.49, 0.6, 0.7, 0.79, 0.86, 0.92, 0.96, 1];
/** How lifted the lens is: 0 the resting pill, 1 the full lens (1.46x as tall). */
const LIFT = [0, 0.07, 0.17, 0.29, 0.47, 0.63, 0.74, 0.84, 0.92, 0.97, 1, 1, 0.97, 0.86, 0.67, 0.5, 0.05, 0];
/** The lens's width against the resting pill's. */
const WIDE = [1, 1, 0.98, 0.97, 0.96, 0.95, 0.945, 0.945, 0.92, 0.92, 0.915, 0.92, 0.94, 0.95, 0.97, 0.99, 1];
/** The lens's rim, 0 to full. */
const RIM = [0, 0.3, 0.7, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.3, 0.15, 0];
/** The pill's grey fill against its resting strength. */
const FILL = [1, 0.7, 0.3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.15, 0.35, 0.5, 0.65, 0.8, 0.9, 0.95, 1];
/**
 * How much the lens magnifies what's in it: the tab's icon and label too. Measured from the
 * orange icon's height (70px at rest, 81 lifted) and the label's width (101px, 117): 1.16x at
 * full lift. It outlasts the lens, easing back over the 7 frames after it's dropped.
 */
const MAG = [1, 1.011, 1.027, 1.046, 1.075, 1.101, 1.118, 1.134, 1.147, 1.155, 1.16, 1.16, 1.157, 1.155, 1.145, 1.115, 1.1, 1.075, 1.045, 1.035, 1.035, 1.03, 1.02, 1];
/** How stretched the bar is, 0 to the most (see BAR_STRETCH). */
const STRETCH = [0, 0.07, 0.21, 0.57, 0.79, 1, 1, 1, 0.86, 0.75, 0.64, 0.5, 0.36, 0.21, 0.14, 0.07, 0];

/** The lens at full lift, against the resting pill. */
export const LENS_TALL = 1.455;
/** The bar at its most stretched: 1222 x 189 against 1194 x 186 device px. */
export const BAR_STRETCH = { x: 1222 / 1194 - 1, y: 189 / 186 - 1 };
/** The whole switch. */
export const SWITCH_MS = (FILL.length - 1) * FRAME;

function at(table: number[], ms: number) {
  const f = Math.max(0, ms / FRAME);
  const i = Math.floor(f);
  if (i >= table.length - 1) return table[table.length - 1];
  return table[i] + (table[i + 1] - table[i]) * (f - i);
}

export interface LensState {
  pos: number;
  lift: number;
  wide: number;
  rim: number;
  fill: number;
  stretch: number;
  mag: number;
}

export const REST: LensState = { pos: 1, lift: 0, wide: 1, rim: 0, fill: 1, stretch: 0, mag: 1 };

export function lensAt(ms: number): LensState {
  return {
    pos: at(POS, ms),
    lift: at(LIFT, ms),
    wide: at(WIDE, ms),
    rim: at(RIM, ms),
    fill: at(FILL, ms),
    stretch: at(STRETCH, ms),
    mag: at(MAG, ms),
  };
}
