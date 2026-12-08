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
import { clock, dur, money } from './format';
import type { IslandStage, Stop } from './stop';
import { dockTimeline, stopCalc } from './stop';

/**
 * One point on the sideways timeline: the same points, states and order as Today's timeline
 * (dockTimeline), so the island never says something Today doesn't (Edward, 7 Dec: the island
 * had its own rules, lit only Detention and filled its lines part way, so a later line could fill
 * before an earlier one).
 */
export type StepState = 'done' | 'current' | 'upcoming';
export type StepIcon = 'pin' | 'clock' | 'check' | 'hourglass' | 'dollar';
export interface Step {
  label: string;
  /** "1:12 PM", the running detention for the lit Detention point, or '' for not yet. */
  time: string;
  state: StepState;
  icon: StepIcon;
}
/** The line after each point but the last: behind you, or ahead. */
export type Seg = 'past' | 'upcoming';

export interface IslandCopy {
  /** Right side of the compact island, e.g. "58:00", "$10", "BOL"; '' for none (free time over an hour). */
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
  /**
   * One fact beside the number, or '' for none: none at any stage now. The rate never changed
   * what a driver does (Edward, 7 Dec: "do u even need the then $20/hr thing?"), and "Waited"
   * after leaving read as a sum that didn't add up. Kept for a fact that earns its place.
   */
  metaLabel: string;
  meta: string;
  /** Free time only: share of free time still left, 1 → 0, drawn as the bar. Otherwise null. */
  progress: number | null;
  /** A button-like call to action under the numbers, or null. Shown instead of the timeline. */
  action: string | null;
  /** Four points, as Today has them: Arrived, Checked in, Free time ends, Detention. */
  steps: Step[];
  /** The three lines between them. */
  segs: Seg[];
  /** Bottom line: where, and the rate when it matters. */
  line: string;
}

/** The points' titles, short enough for a quarter of the island. */
const SHORT: Record<string, string> = { 'Arrived at gate': 'Arrived', 'Appointment time': 'Appt' };

export function islandCopy(
  stage: IslandStage,
  stop: Stop,
  now: number,
  rules: Rules,
  place: { name: string; short: string; load: string },
): IslandCopy | null {
  if (stage === 0) return null;
  const c = stopCalc(stop, now, rules);
  const owed = money(c.owed);
  // The compact island in whole dollars, what's been earned so far: "$16.67" is 51pt and a
  // compact side has 43 (Edward, 7 Dec). The cents are in the expanded view.
  const owedWhole = `$${Math.floor(c.owed).toLocaleString('en-US')}`;
  const where = place.load ? `${place.name} · Load ${place.load}` : place.name;
  // Today's points, less the BOL (it has its own button once you leave). With the clock from
  // the appointment that's five: the latest four, so the earliest done one goes.
  const events = dockTimeline(stop, now, rules).filter((e) => e.icon !== 'doc').slice(-4);
  const left = stage >= 4;
  const steps: Step[] = events.map((e) => ({
    label: SHORT[e.title] ?? e.title,
    // Detention lit: how long so far (Today says "Now", with the running time under it).
    // The lit point's figure is what shows: detention's running time, or when free time ends.
    time: e.icon === 'dollar' && e.state !== 'upcoming' ? dur(c.paidMin) : (e.time ?? ''),
    // Once you've left, nothing is still happening: every point you passed is done.
    state: left && e.state === 'current' ? 'done' : e.state,
    icon: e.icon as StepIcon,
  }));
  const segs: Seg[] = events.slice(0, -1).map((e) => (left || e.segment === 'past' ? 'past' : 'upcoming'));
  const tl = { steps, segs };
  switch (stage) {
    case 1: {
      const span = Math.max(1, c.freeEnd - c.start);
      const leftMin = Math.max(0, c.freeEnd - Math.max(now, c.start));
      // As iOS draws a countdown timer ("58:00", "1:05:00"), so the web prototype reads as the
      // phone does; the demo clock moves in whole minutes, so seconds stay :00.
      const left = timerText(leftMin);
      return {
        // Only in the last hour: over an hour "1:58:00" is 55pt, past the 43 a compact side has,
        // and a Live Activity can only count down live as h:mm:ss. The ring says it till then.
        compact: leftMin <= 60 ? left : '', compactLime: false, title: 'Free time left',
        label: 'Free time left', value: left, valueLime: false,
        metaLabel: '', meta: '',
        // Not checked in yet: the one thing to do, as on Today, in the island and on the lock
        // screen alike (they had a button on one and a timeline on the other).
        progress: Math.min(1, leftMin / span), action: stop.checkin == null ? 'I checked in' : null, ...tl,
        line: where,
      };
    }
    case 2:
    case 3:
      return {
        compact: owedWhole, compactLime: true, title: stage === 2 ? 'Detention started' : 'Detention so far',
        label: stage === 2 ? 'Detention started' : 'Detention so far', value: owed, valueLime: true,
        metaLabel: '', meta: '',
        progress: null, action: null, ...tl,
        line: where,
      };
    case 4:
      return {
        // Short enough for iOS's 52pt compact side, and the same noun as the button. "Snap BOL"
        // didn't fit and said "snap" where the app says "add" (Edward, 7 Dec).
        // White, as Today's "Add your BOL" button: lime is money, and the BOL isn't.
        compact: 'BOL', compactLime: false, title: `You left ${place.short}`,
        label: 'Detention', value: owed, valueLime: true,
        // Nothing beside the amount (Edward, 7 Dec): "Waited 1h 48m" next to $16.00 at $20/hr
        // read as a sum that didn't add up (the first hour was free), and your in and out times
        // are on the BOL screen the button opens, where they're checked.
        metaLabel: '', meta: '',
        progress: null, action: 'Add your BOL', ...tl,
        line: `Left ${clock(stop.leave ?? now)} · ${where}`,
      };
    case 5:
      return {
        // Never in the island: iOS removes an ended Live Activity from it at once. The lock
        // screen keeps the card, which doesn't use this.
        compact: owedWhole, compactLime: true, title: 'Stop logged',
        label: 'Stop logged', value: owed, valueLime: true,
        metaLabel: '', meta: '',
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
