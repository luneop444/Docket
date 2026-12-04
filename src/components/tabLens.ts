/**
 * The tab bar's switch as physics, fitted to Edward's screen recording of iOS 26's Clock app
 * (3 Dec, 60fps, 1320x2868): the lens tracked frame by frame through its six switches.
 *
 * - Position: a spring, omega 18.4 rad/s, damping 0.86 (SwiftUI: response 0.34s, damping
 *   fraction 0.86). The same in the three switches that could be tracked throughout (each fits
 *   within 0.5%): out smoothly, 99% there at 250ms, a 0.5% overshoot.
 * - Lift: the pill rises into the lens while the tab's held and drops when it's let go (in the
 *   recording a quick tap dropped it mid-slide). A spring, omega 17, damping 0.58 (fitted to the
 *   cleanest switch). Lifted, it's 1.5x the pill's height and 4.5% narrower; it lands a little
 *   off its width and springs back (10 frames in the recording).
 * - Magnification: 1.16x lifted (icon 70 to 81px, label 101 to 117px), lagging the lift a
 *   little, so it outlasts the lens by a few frames.
 * - The bar stretches with the lens's speed (most at frames 4-6, when it's fastest: 2.3% wide,
 *   1.6% tall for a one-tab move), and glows round the lens: 12% white beside it, falling off
 *   smoothly (to 1/e at 520 device px, 173pt: still +8 levels 200pt away), up in 3 frames, fading with a 100ms time constant.
 * - The grey fill fades back once the lens is down (8 frames).
 */

/** Spring constants: rad/s and damping ratio. */
const POS = { w: 18.4, z: 0.86 };
const LIFT = { w: 17, z: 0.58 };
const WIDE = { w: 18, z: 0.6 };
/** First-order time constants, s. */
const MAG_TAU = 0.05;
const BLOOM_UP = 0.02;
const BLOOM_DOWN = 0.1;
const FILL_TAU = 0.045;
/**
 * The shortest hold, s. A click has none; in the recording two of the three taps held the lens
 * up ~180ms (it dropped from frame 11), the third ~100ms.
 */
const MIN_HOLD = 0.18;

/** Lifted, against the resting pill. */
export const LENS_TALL = 1.5;
const LENS_NARROW = 0.045;
const MAG = 0.16;
/** The bar at its most stretched for a one-tab move: 1222 x 189 against 1194 x 186 device px. */
export const BAR_STRETCH = { x: 1222 / 1194 - 1, y: 189 / 186 - 1 };
/** The glow: its strength beside the lens, and how far (pt) it takes to fall to 1/e. */
export const BLOOM = { a: 0.12, reach: 173 };

export interface LensState {
  /** The lens's centre, px along the bar. */
  cx: number;
  lift: number;
  wide: number;
  rim: number;
  fill: number;
  stretch: number;
  mag: number;
  bloom: number;
}

/** The fastest a one-tab move gets, in tab widths a second (for the stretch). */
const PEAK_V = (() => {
  const s = { x: 0, v: 0 };
  let best = 0;
  for (let i = 0; i < 240; i++) {
    spring(s, 1, POS, 1 / 240);
    best = Math.max(best, Math.abs(s.v));
  }
  return best;
})();

function spring(s: { x: number; v: number }, target: number, k: { w: number; z: number }, dt: number) {
  // Small fixed steps: the same at 60 or 120 frames a second, or across a dropped frame.
  let left = dt;
  while (left > 1e-9) {
    const h = Math.min(left, 1 / 240);
    s.v += (-k.w * k.w * (s.x - target) - 2 * k.z * k.w * s.v) * h;
    s.x += s.v * h;
    left -= h;
  }
}
const follow = (x: number, target: number, tau: number, dt: number) => target + (x - target) * Math.exp(-dt / tau);

export class Lens {
  private pos = { x: 0, v: 0 };
  private lift = { x: 0, v: 0 };
  private wide = { x: 1, v: 0 };
  private mag = 0;
  private bloom = 0;
  private fill = 1;
  private target = 0;
  private tabW = 1;
  private held = false;
  private heldFor = 0;
  private holdAtLeast = MIN_HOLD;

  /** Straight to a tab, no motion (first layout, a link, reduced motion). */
  place(cx: number, tabW: number) {
    this.pos = { x: cx, v: 0 };
    this.target = cx;
    this.tabW = tabW;
    this.lift = { x: 0, v: 0 };
    this.wide = { x: 1, v: 0 };
    this.mag = this.bloom = 0;
    this.fill = 1;
    this.held = false;
  }

  /**
   * Off to a tab. The lens stays lifted as long as the finger was down (`hold`, s), and at
   * least MIN_HOLD (a click has no hold).
   */
  go(cx: number, tabW: number, hold: number) {
    this.target = cx;
    this.tabW = tabW;
    this.held = true;
    this.heldFor = 0;
    this.holdAtLeast = Math.max(MIN_HOLD, Math.min(hold, 0.6));
  }

  step(dt: number) {
    dt = Math.min(dt, 1 / 30);
    if (this.held) {
      this.heldFor += dt;
      if (this.heldFor >= this.holdAtLeast) this.held = false;
    }
    spring(this.pos, this.target, POS, dt);
    spring(this.lift, this.held ? 1 : 0, LIFT, dt);
    const l = Math.max(0, this.lift.x);
    spring(this.wide, 1 - LENS_NARROW * l, WIDE, dt);
    this.mag = follow(this.mag, l, MAG_TAU, dt);
    this.bloom = follow(this.bloom, this.held ? 1 : 0, this.held ? BLOOM_UP : BLOOM_DOWN, dt);
    // The fill goes at once and comes back only when the lens is (nearly) down.
    const down = !this.held && l < 0.08;
    this.fill = follow(this.fill, down ? 1 : 0, down ? FILL_TAU : 0.012, dt);
  }

  state(): LensState {
    const l = Math.max(0, this.lift.x);
    return {
      cx: this.pos.x,
      lift: l,
      wide: this.wide.x,
      rim: Math.min(1, l * 3),
      fill: this.fill,
      stretch: Math.min(1.6, Math.abs(this.pos.v) / (PEAK_V * this.tabW)),
      mag: 1 + MAG * Math.min(1.1, this.mag),
      bloom: this.bloom,
    };
  }

  /**
   * Still sliding or lifted? Past this only the fill and the glow are settling: nothing that
   * moves, so other work can go ahead without it showing.
   */
  moving() {
    return this.held || Math.abs(this.pos.x - this.target) > 0.5 || Math.abs(this.pos.v) > 5 || this.lift.x > 0.05;
  }

  /**
   * Settled to the eye: down, arrived, the fill back and the glow all but gone (under 1.5%
   * white). Heavy work waits for this: a hitch while the fill or glow still fades shows.
   */
  quiet() {
    return !this.moving() && this.fill > 0.95 && this.bloom < 0.12;
  }

  /** Still moving, so worth another frame? */
  busy() {
    return (
      this.held ||
      Math.abs(this.pos.x - this.target) > 0.05 ||
      Math.abs(this.pos.v) > 0.5 ||
      Math.abs(this.lift.x) > 0.002 ||
      Math.abs(this.lift.v) > 0.01 ||
      Math.abs(this.wide.x - 1) > 0.0005 ||
      this.mag > 0.003 ||
      this.bloom > 0.004 ||
      this.fill < 0.995
    );
  }
}
