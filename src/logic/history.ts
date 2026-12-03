/**
 * Stops the driver has logged with the real clock, grouped into pay weeks for
 * the Paycheck tab. Weeks run Monday to Sunday.
 */
import { calc, type Rules } from './detention';
import type { WeekLoad } from './sampleData';
import type { Stop } from './stop';

export interface LoggedStop {
  /** Stable id (the epoch ms the stop started). Also the key for settlement marks. */
  id: string;
  place: string;
  /** Load number, "" if none was entered. */
  load: string;
  /** Epoch ms of local midnight on the day the stop started. */
  dayStart: number;
  /** Minutes after `dayStart`. */
  arrive: number;
  appt: number;
  leave: number;
  brk: number;
  bol: boolean;
  /** Times read off the BOL photo, if any. */
  bolIn?: number | null;
  bolOut?: number | null;
}

export interface PayWeek {
  key: string;
  label: string;
  loads: WeekLoad[];
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Mon Nov 9" */
export function dayLabel(ms: number): string {
  const d = new Date(ms);
  return `${DAYS[d.getDay()]} ${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/** "Thu, Nov 12" for the header and lock screen: the real date for a live stop, the sample day otherwise. */
export function headerDate(stop: Stop, sampleLabel: string): string {
  if (!stop.live || stop.dayStart == null) return sampleLabel;
  const [d, m, n] = dayLabel(stop.dayStart).split(' ');
  return `${d}, ${m} ${n}`;
}

/** Local midnight on the Monday of the week containing `ms`. */
export function weekStart(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/** "Week of Nov 9" */
export function weekLabel(start: number): string {
  const d = new Date(start);
  return `Week of ${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/**
 * Longest wait Docket takes as real: a day. Past that, "I left" almost certainly never got
 * tapped and the clock kept running (a 104-hour wait, Edward, 30 Nov), so the stop is
 * flagged for the driver to fix and left out of claims and totals until they do.
 */
export const LONG_STOP = 24 * 60;

/** The stop ran longer than any real wait: the leave time needs the driver. */
export const tooLong = (h: Pick<LoggedStop, 'arrive' | 'leave'>) => h.leave - h.arrive > LONG_STOP;

/** One shipper or receiver the driver has stopped at: visits, typical wait, times past free. */
export interface Place {
  name: string;
  visits: number;
  /** Median wait, minutes. */
  wait: number;
  pastFree: number;
}

/** The driver's places, most visits first. Stops waiting on a fix don't count. */
export function placesFrom(history: LoggedStop[], rules: Rules): Place[] {
  const by = new Map<string, LoggedStop[]>();
  for (const h of history) if (!tooLong(h)) by.set(h.place, [...(by.get(h.place) ?? []), h]);
  return [...by.entries()]
    .map(([name, hs]) => {
      const waits = hs.map((h) => h.leave - h.arrive).sort((a, b) => a - b);
      return {
        name,
        visits: hs.length,
        // The middle wait; with an even count, halfway between the two middle ones.
        wait: (waits[Math.floor((waits.length - 1) / 2)] + waits[Math.floor(waits.length / 2)]) / 2,
        pastFree: hs.filter((h) => calc(h.arrive, h.appt, h.leave, h.brk, rules).owed > 0).length,
      };
    })
    .sort((a, b) => b.visits - a.visits || a.name.localeCompare(b.name));
}

/** A finished live stop as a history entry, or null if it can't be one. */
export function toLogged(stop: Stop, place: string, load: string): LoggedStop | null {
  if (!stop.live || stop.dayStart == null || stop.arrive == null || stop.leave == null) return null;
  return {
    id: stop.id ?? String(stop.dayStart + stop.arrive * 60000),
    place,
    load,
    dayStart: stop.dayStart,
    arrive: stop.arrive,
    appt: stop.appt ?? stop.arrive,
    leave: stop.leave,
    brk: stop.brk,
    bol: stop.bol,
    bolIn: stop.bolTimes?.in ?? null,
    bolOut: stop.bolTimes?.out ?? null,
  };
}

/** Add or replace (same id) an entry, newest first. */
export function upsert(history: LoggedStop[], entry: LoggedStop): LoggedStop[] {
  return [entry, ...history.filter((h) => h.id !== entry.id)].sort(
    (a, b) => b.dayStart + b.arrive * 60000 - (a.dayStart + a.arrive * 60000),
  );
}

export const toWeekLoad = (h: LoggedStop): WeekLoad => ({
  id: h.id,
  number: h.load || undefined,
  name: h.place,
  day: dayLabel(h.dayStart),
  arrive: h.arrive,
  appt: h.appt,
  leave: h.leave,
  brk: h.brk,
});

/** Pay weeks with logged stops, newest first (none before the first stop is logged). */
export function payWeeks(history: LoggedStop[]): PayWeek[] {
  const byWeek = new Map<number, LoggedStop[]>();
  for (const h of history) {
    const k = weekStart(h.dayStart + h.arrive * 60000);
    byWeek.set(k, [...(byWeek.get(k) ?? []), h]);
  }
  return [...byWeek.entries()]
    .sort(([a], [b]) => b - a)
    .map(([k, hs]) => ({
      key: String(k),
      label: weekLabel(k),
      // Oldest first inside a week, like a settlement.
      loads: [...hs].reverse().map(toWeekLoad),
    }));
}

/**
 * Your usual wait: the middle of your logged stops' waits, minutes. Null with no stops logged.
 * Stops waiting on a fix don't count (their wait is a missed "I left", not a wait).
 */
export function usualWait(history: LoggedStop[]): number | null {
  const w = history.filter((h) => !tooLong(h)).map((h) => h.leave - h.arrive).sort((a, b) => a - b);
  if (!w.length) return null;
  return (w[Math.floor((w.length - 1) / 2)] + w[Math.floor(w.length / 2)]) / 2;
}
