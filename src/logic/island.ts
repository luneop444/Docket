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
 * right, then the bar or the action, then a line saying where. The old 4-step bar counted app
 * stages, which meant nothing to a driver, so it's gone.
 */
import type { Rules } from './detention';
import { clock, dur, hm, money, rateShort } from './format';
import type { IslandStage, Stop } from './stop';
import { stopCalc } from './stop';

export interface IslandCopy {
  /** Right side of the compact island, e.g. "1:58", "$10.50", "Snap BOL", "✓ $10.50". */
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
  /** A button-like call to action under the numbers, or null. */
  action: string | null;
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
  const waited = hm((stop.leave ?? now) - arrive);
  const owed = money(c.owed);
  const rate = rateShort(rules.rate);
  const where = place.load ? `${place.name} · Load ${place.load}` : place.name;
  switch (stage) {
    case 1: {
      const span = Math.max(1, c.freeEnd - c.start);
      const leftMin = Math.max(0, c.freeEnd - Math.max(now, c.start));
      const left = hm(leftMin);
      return {
        compact: left, compactLime: false, title: 'Free time left',
        label: 'Free time left', value: left, valueLime: false,
        metaLabel: 'Pay starts', meta: clock(c.freeEnd),
        progress: Math.min(1, leftMin / span), action: null,
        line: `Then ${rate} · ${where}`,
      };
    }
    case 2:
    case 3:
      return {
        compact: owed, compactLime: true, title: stage === 2 ? 'Detention started' : 'Detention so far',
        label: stage === 2 ? 'Detention started' : 'Detention so far', value: owed, valueLime: true,
        metaLabel: 'Waited', meta: waited,
        progress: null, action: null,
        line: `${rate} since ${clock(c.freeEnd)} · ${place.name}`,
      };
    case 4:
      return {
        compact: 'Snap BOL', compactLime: true, title: `You left ${place.short}`,
        label: `Detention at ${place.short}`, value: owed, valueLime: true,
        metaLabel: 'Left', meta: clock(stop.leave ?? now),
        progress: null, action: 'Snap your signed BOL',
        line: `${waited} waited · ${where}`,
      };
    case 5:
      return {
        compact: `✓ ${owed}`, compactLime: true, title: 'Stop logged',
        label: 'Stop logged', value: owed, valueLime: true,
        metaLabel: 'Waited', meta: dur(c.wait),
        progress: null, action: null,
        line: 'Docket checks it against your settlement',
      };
  }
}
