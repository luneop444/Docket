/**
 * What the Dynamic Island and lock screen Live Activity say at each stage
 * (Figma "Live Activity · Dynamic Island", node 144:223).
 *
 * Each stage has one job, and the layout follows it (2 Dec):
 *   1 Free time: how long until pay starts. A countdown, and a bar that drains to it.
 *   2–3 Detention: money is adding up. The amount leads, in lime.
 *   4 Left: the one thing left to do is snap the BOL, so that's the compact text and a button.
 *   5 Logged: done, with the amount.
 * Expanded and lock screen share one shape: a small label over the big number, one fact on the
 * right, then the stop's timeline sideways (Edward, 2 Dec: the Today timeline, Arrived → Checked
 * in → Free time ends → Detention, instead of 4 bars that counted app stages), then where.
 * After leaving, the timeline is all done, so the BOL button takes its place.
 */
import type { Rules } from './detention';
import { clock, dur, money, rateShort } from './format';
import type { IslandStage, Stop } from './stop';
import { stopCalc } from './stop';

/** One point on the sideways timeline. `skipped`: checked in was never tapped, and that's fine. */
export type StepState = 'done' | 'now' | 'next' | 'skipped';
export interface Step {
  label: string;
  /** "1:12 PM", a running duration for detention, or '' for not yet. */
  time: string;
  state: StepState;
}
/** The line between two steps: how far along (0–1), and lime for paid time. */
export interface Seg {
  fill: number;
  lime: boolean;
}

export interface IslandCopy {
  /** Right side of the compact island, e.g. "58:00", "$10.50", "BOL". */
  compact: string;
  /** Lime (money adding up, or the next thing to do) or white. */
  compactLime: boolean;
  /** For screen readers: what the activity is about right now. */
  title: string;
  /** Small label over the big number, e.g. "Free time left". */
  label: string;
  /** The big number. */
  value: string;
  valueLime: boolean;
  /** The one fact on the right, label over value, e.g. "Pay starts" / "4:00 PM". */
  metaLabel: string;
  meta: string;
  /** Free time only: share of free time still left, 1 → 0, drawn as the bar. Otherwise null. */
  progress: number | null;
  /** A button-like call to action under the numbers, or null. Shown instead of the timeline. */
  action: string | null;
  /** Arrived, Checked in, Free time ends, Detention. */
  steps: Step[];
  /** The three lines between them. */
  segs: Seg[];
  /** Bottom line: where, and the rate when it matters. */
  line: string;
}

export function islandCopy(
  stage: IslandStage,
  stop: Stop,
  now: number,
  rules: Rules,
  place: { name: string; short: string; load: string },
): IslandCopy | null {
  if (stage === 0) return null;
  const c = stopCalc(stop, now, rules);
  const arrive = stop.arrive ?? now;
  // Durations as "1h 52m": beside clock times like "Pay starts 2:12 PM", "1:52" read as a time
  // of day (Edward, 7 Dec).
  const waited = dur((stop.leave ?? now) - arrive);
  const owed = money(c.owed);
  const rate = rateShort(rules.rate);
  const where = place.load ? `${place.name} · Load ${place.load}` : place.name;
  const paid = stage >= 2;
  const checked = stop.checkin != null;
  const freeUsed = Math.min(1, Math.max(0, now - c.start) / Math.max(1, c.freeEnd - c.start));
  const steps: Step[] = [
    { label: 'Arrived', time: clock(arrive), state: 'done' },
    { label: 'Checked in', time: checked ? clock(stop.checkin!) : '', state: checked ? 'done' : paid ? 'skipped' : 'next' },
    { label: 'Pay starts', time: clock(c.freeEnd), state: paid ? 'done' : 'next' },
    { label: 'Detention', time: paid ? dur(c.paidMin) : '', state: stage >= 4 ? 'done' : paid ? 'now' : 'next' },
  ];
  const segs: Seg[] = [
    { fill: checked || paid ? 1 : 0, lime: false },
    { fill: paid ? 1 : freeUsed, lime: false },
    { fill: paid ? 1 : 0, lime: true },
  ];
  const tl = { steps, segs };
  switch (stage) {
    case 1: {
      const span = Math.max(1, c.freeEnd - c.start);
      const leftMin = Math.max(0, c.freeEnd - Math.max(now, c.start));
      // As iOS draws a countdown timer ("58:00", "1:05:00"), so the web prototype reads as the
      // phone does; the demo clock moves in whole minutes, so seconds stay :00.
      const left = timerText(leftMin);
      return {
        compact: left, compactLime: false, title: 'Free time left',
        label: 'Free time left', value: left, valueLime: false,
        metaLabel: 'Then', meta: rate,
        progress: Math.min(1, leftMin / span), action: null, ...tl,
        line: where,
      };
    }
    case 2:
    case 3:
      return {
        compact: owed, compactLime: true, title: stage === 2 ? 'Detention started' : 'Detention so far',
        label: stage === 2 ? 'Detention started' : 'Detention so far', value: owed, valueLime: true,
        // The rate, not "Waited": beside the timeline's Detention time, a second, longer duration
        // made you work out which one is paid (Edward, 7 Dec). The rate is what the amount grows by.
        metaLabel: 'Rate', meta: rate,
        progress: null, action: null, ...tl,
        line: where,
      };
    case 4:
      return {
        // Short enough for iOS's 52pt compact side, and the same noun as the button. "Snap BOL"
        // didn't fit and said "snap" where the app says "add" (Edward, 7 Dec).
        compact: 'BOL', compactLime: true, title: `You left ${place.short}`,
        label: 'Detention', value: owed, valueLime: true,
        metaLabel: 'Waited', meta: waited,
        progress: null, action: 'Add your BOL', ...tl,
        line: `Left ${clock(stop.leave ?? now)} · ${where}`,
      };
    case 5:
      return {
        // Never in the island: iOS removes an ended Live Activity from it at once. The lock
        // screen keeps the card, which doesn't use this.
        compact: owed, compactLime: true, title: 'Stop logged',
        label: 'Stop logged', value: owed, valueLime: true,
        metaLabel: 'Rate', meta: rate,
        progress: null, action: null, ...tl,
        line: 'Docket checks it against your settlement',
      };
  }
}

/** 58 → "58:00", 65 → "1:05:00": a countdown as iOS's timer text draws it. */
export function timerText(min: number): string {
  const m = Math.max(0, Math.floor(min));
  const h = Math.floor(m / 60);
  return h ? `${h}:${String(m % 60).padStart(2, '0')}:00` : `${m}:00`;
}
