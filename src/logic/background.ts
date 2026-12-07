/**
 * What the phone does while Docket is closed: which facilities to fence,
 * what a fence crossing means for the stop, and which reminders to schedule.
 * No UI or native imports, so it runs in the background task and in tests.
 */
import type { Rules } from './detention';
import { clock } from './format';
import type { LatLon } from './geo';
import { stopCalc, type Stop } from './stop';

/** iOS watches at most 20 regions per app. */
export const MAX_FENCES = 20;
/** One radius for in and out: between the foreground watcher's 250 m in and 600 m out. */
export const FENCE_RADIUS_M = 300;

export interface Fence {
  identifier: string;
  latitude: number;
  longitude: number;
  radius: number;
}

/** The watched stop first, then the other saved facilities, up to the iOS limit. */
export function fenceRegions(placeCoords: Record<string, LatLon>, watched: string | null): Fence[] {
  const names = Object.keys(placeCoords).sort((a, b) => (a === watched ? -1 : b === watched ? 1 : 0));
  return names.slice(0, MAX_FENCES).map((name) => ({
    identifier: name,
    latitude: placeCoords[name].lat,
    longitude: placeCoords[name].lon,
    radius: FENCE_RADIUS_M,
  }));
}

/** A fence crossing saved by the background task, applied when Docket opens. */
export interface FenceRecord {
  type: 'enter' | 'exit';
  place: string;
  /** Epoch ms. */
  at: number;
}

/** Only what the task needs to know about the app's saved state. */
export interface FenceContext {
  /** The facility Docket is watching (the load's last drop), or null with no load. */
  watched: string | null;
  phase: Stop['phase'];
  live: boolean;
}

export type FenceAction = 'arrive' | 'left' | null;

/** Pulling into the watched stop starts the clock; driving out of a live stop asks if you left. */
export function fenceAction(ctx: FenceContext, r: FenceRecord): FenceAction {
  if (!ctx.watched || r.place !== ctx.watched) return null;
  if (r.type === 'enter' && ctx.phase === 'idle') return 'arrive';
  if (r.type === 'exit' && ctx.phase === 'dock' && ctx.live) return 'left';
  return null;
}

const timeOf = (ms: number) => {
  const d = new Date(ms);
  return clock(d.getHours() * 60 + d.getMinutes());
};

/** The notification shown when a crossing happens with Docket closed. */
export function fenceNotice(action: Exclude<FenceAction, null>, short: string, at: number): { title: string; body: string } {
  return action === 'arrive'
    ? { title: `Clock started at ${short}`, body: `Docket saw you pull in at ${timeOf(at)}. Open it to check in or undo.` }
    : { title: `Left ${short}?`, body: `Docket saw you drive out at ${timeOf(at)}. Open it to stop the clock.` };
}

export interface Reminder {
  /** Fixed ids, so scheduling again replaces instead of piling up. */
  id: 'free-soon' | 'detention' | 'claim-unsent' | 'settlement-day';
  /** Epoch ms. */
  at: number;
  title: string;
  body: string;
  /** Where tapping it opens (Today when left out). */
  url?: string;
}

export const REMINDER_IDS: Reminder['id'][] = ['free-soon', 'detention', 'claim-unsent', 'settlement-day'];

/** How long after leaving an unsent claim gets its reminder: inside the 24 to 48 hours many companies allow. */
export const CLAIM_NUDGE_MS = 20 * 3600_000;

/**
 * One reminder for claims still unsent (Edward, 5 Dec: "what if you don't want to send it now"),
 * timed from the oldest one's stop: many companies want a claim within a day or two. Real stops
 * only (`leftAt` from the real clock); none once its time has passed.
 */
export function claimReminder(unsent: { name: string; owed: number; leftAt: number }[], nowMs: number): Reminder | null {
  const due = unsent.map((u) => ({ ...u, at: u.leftAt + CLAIM_NUDGE_MS })).filter((u) => u.at > nowMs).sort((a, b) => a.at - b.at);
  if (!due.length) return null;
  const first = due[0];
  const more = due.length - 1;
  return {
    id: 'claim-unsent',
    at: first.at,
    title: more ? `${due.length} claims not sent yet` : 'Claim not sent yet',
    body: `$${first.owed.toFixed(2)} detention from ${first.name}${more ? ` and ${more} more` : ''}. Many companies want it within a day or two.`,
    url: '/paycheck',
  };
}

/**
 * Settlement day (Edward, 7 Dec: a reminder, not a card on Today): when the next settlement is
 * due to be checked, a notice that opens the camera. Not before 9 in the morning; none once
 * that time has passed (Claims' tab badge says it then).
 */
export function settlementReminder(dueAt: number | null, owed: number, loads: number, nowMs: number): Reminder | null {
  if (dueAt == null) return null;
  const d = new Date(dueAt);
  if (d.getHours() < 9) d.setHours(9, 0, 0, 0);
  const at = d.getTime();
  if (at <= nowMs) return null;
  return {
    id: 'settlement-day',
    at,
    title: 'Settlement day',
    body: `Check your $${owed.toFixed(2)} of detention was paid on ${loads} load${loads === 1 ? '' : 's'}. Scan your settlement.`,
    url: '/settlement?go=scan',
  };
}

/** Reminders for a live stop at the dock, from the real clock. Nothing for prototype stops or times already past. */
export function stopReminders(stop: Stop, rules: Rules, short: string, nowMs: number): Reminder[] {
  if (stop.phase !== 'dock' || !stop.live || stop.dayStart == null || stop.arrive == null) return [];
  const freeEnd = stopCalc(stop, stop.arrive, rules).freeEnd;
  const ms = (min: number) => stop.dayStart! + min * 60000;
  const list: Reminder[] = [
    {
      id: 'free-soon',
      at: ms(freeEnd - 15),
      title: `Free time ends in 15 minutes`,
      body: `At ${short}, detention starts at ${clock(freeEnd % 1440)}. Check in if you haven't.`,
    },
    {
      id: 'detention',
      at: ms(freeEnd),
      title: `Detention started at ${short}`,
      // The moment the signed BOL starts to matter, and the phone is likely in a pocket: the ask
      // goes here too, not only in Your times (Edward, 5 Dec).
      body: `Docket is counting what you're owed. Get your BOL signed with in and out times before you leave.`,
    },
  ];
  return list.filter((r) => r.at > nowMs);
}

/** Walk queued crossings in time order, as if each had been seen live (pulled in, then drove out). */
export function planFence(ctx: FenceContext, records: FenceRecord[]): { action: Exclude<FenceAction, null>; at: number }[] {
  const out: { action: Exclude<FenceAction, null>; at: number }[] = [];
  let c = ctx;
  for (const r of [...records].sort((a, b) => a.at - b.at)) {
    const action = fenceAction(c, r);
    if (!action) continue;
    out.push({ action, at: r.at });
    if (action === 'arrive') c = { ...c, phase: 'dock', live: true };
    else break; // After "left?" the driver decides; later crossings wait for that.
  }
  return out;
}
