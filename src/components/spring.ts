/**
 * The app's motion: one spring, measured from iOS itself (Edward's screen recording of the
 * Clock app's tab bar, 3 Dec, tracked frame by frame): omega 18.4 rad/s, damping 0.86. In
 * SwiftUI terms response 0.34s, damping fraction 0.86: out smoothly, 99% there at 250ms, a 0.5%
 * overshoot. Things that open, close and move use it, so they all move alike.
 */
export const SYSTEM_SPRING = { w: 18.4, z: 0.86 };

export interface SpringState {
  x: number;
  v: number;
}

/** Steps a spring towards `target` by `dt` seconds, in small fixed steps (the same at any frame rate). */
export function stepSpring(s: SpringState, target: number, dt: number, k = SYSTEM_SPRING) {
  let left = Math.min(dt, 1 / 20);
  while (left > 1e-9) {
    const h = Math.min(left, 1 / 240);
    s.v += (-k.w * k.w * (s.x - target) - 2 * k.z * k.w * s.v) * h;
    s.x += s.v * h;
    left -= h;
  }
}

/** At rest on `target`, to well under a pixel on anything this app moves. */
export const settled = (s: SpringState, target: number) => Math.abs(s.x - target) < 0.001 && Math.abs(s.v) < 0.01;

/** React Native's Animated.spring with the same constants (mass 1), for native. */
export const SYSTEM_SPRING_RN = { stiffness: SYSTEM_SPRING.w ** 2, damping: 2 * SYSTEM_SPRING.z * SYSTEM_SPRING.w, mass: 1 };

/**
 * The same spring as an easing curve over SPRING_MS, for Animated.timing: the closed-form
 * response of the system spring from rest, 0 to 1. Timing steps on every frame, where
 * Animated.spring on the web stalled every third frame in recordings.
 */
export const SPRING_MS = 520;
export function springEase(p: number): number {
  const { w, z } = SYSTEM_SPRING;
  const t = (p * SPRING_MS) / 1000;
  const wd = w * Math.sqrt(1 - z * z);
  const x = 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t));
  return p >= 1 ? 1 : x;
}
