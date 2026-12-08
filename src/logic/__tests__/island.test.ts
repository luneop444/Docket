import { describe, expect, it } from '@jest/globals';
import { defaultRules } from '../detention';
import { islandCopy } from '../island';
import { freshStop, type Stop } from '../stop';

const t = (h: number, m: number) => h * 60 + m;
const place = { name: 'Harbor Foods DC', short: 'Harbor Foods', load: '48262' };
const stop = (over: Partial<Stop>): Stop => ({ ...freshStop(), phase: 'dock', arrive: t(13, 48), ...over });

describe('islandCopy (one job per stage)', () => {
  it('stage 0 shows nothing', () => {
    expect(islandCopy(0, freshStop(), 0, defaultRules, place)).toBeNull();
  });
  it('1 · Free time: white countdown to pay, with a draining bar', () => {
    const c = islandCopy(1, stop({}), t(14, 2), defaultRules, place)!;
    // Over an hour left: no countdown (it wouldn't fit), the ring says it.
    expect(c.compact).toBe('');
    expect(c.compactLime).toBe(false);
    expect(c.label).toBe('Free time left');
    // No rate: it never changes on a stop, so it changed nothing a driver does.
    expect([c.metaLabel, c.meta]).toEqual(['', '']);
    expect(c.progress).toBeCloseTo(118 / 120);
    // Not checked in yet: the one thing to do, as on Today.
    expect(c.action).toBe('I checked in');
    expect(c.line).toBe('Harbor Foods DC · Load 48262');
  });
  it("1 · the sideways timeline is Today's: one point lit, the rail behind you up to it", () => {
    const c = islandCopy(1, stop({ checkin: t(13, 55) }), t(15, 0), defaultRules, place)!;
    expect(c.action).toBeNull();
    expect(c.steps.map((x) => [x.label, x.time, x.state, x.icon])).toEqual([
      // The clock starts at the appointment here: five points, so the latest four.
      ['Checked in', '1:55 PM', 'done', 'check'],
      ['Appt', '2:00 PM', 'done', 'clock'],
      // The lit point carries what comes next: when free time ends.
      ['Free time ends', '4:00 PM', 'current', 'hourglass'],
      ['Detention', '', 'upcoming', 'dollar'],
    ]);
    // No part-filled lines: behind you or ahead (a later one filled before an earlier one).
    expect(c.segs).toEqual(['past', 'past', 'upcoming']);
  });
  it('1 · under an hour, the countdown reads as iOS draws it', () => {
    expect(islandCopy(1, stop({}), t(15, 2), defaultRules, place)!.compact).toBe('58:00');
  });
  it('1 · the bar is empty once free time is used up', () => {
    expect(islandCopy(1, stop({}), t(16, 0), defaultRules, place)!.progress).toBe(0);
  });
  it('2 · Detention started: $0.00 in lime, no bar', () => {
    const c = islandCopy(2, stop({}), t(16, 0), defaultRules, place)!;
    expect(c.compact).toBe('$0');
    expect(c.compactLime).toBe(true);
    expect(c.label).toBe('Detention started');
    expect(c.progress).toBeNull();
  });
  it('3 · Detention so far: $10.50, 21m of it paid', () => {
    const c = islandCopy(3, stop({}), t(16, 21), defaultRules, place)!;
    expect(c.value).toBe('$10.50');
    expect([c.metaLabel, c.meta]).toEqual(['', '']);
    expect(c.line).toBe('Harbor Foods DC · Load 48262');
    // Never tapped "I checked in": as on Today, it waits after what's done, unlit, and Detention
    // is the lit point with its running time.
    expect(c.steps.map((x) => [x.label, x.state])).toEqual([
      ['Appt', 'done'],
      ['Free time ends', 'done'],
      ['Checked in', 'upcoming'],
      ['Detention', 'current'],
    ]);
    expect(c.steps[3].time).toBe('21m');
    expect(c.segs).toEqual(['past', 'past', 'past']);
  });
  it('4 · Left: the compact island and the button both ask for the BOL', () => {
    const c = islandCopy(4, stop({ phase: 'left', leave: t(16, 21) }), t(16, 21), defaultRules, place)!;
    expect(c.compact).toBe('BOL');
    expect(c.compactLime).toBe(false);
    expect(c.action).toBe('Add your BOL');
    // Nothing beside the amount: "Waited" read as a sum that didn't add up.
    expect([c.metaLabel, c.meta]).toEqual(['', '']);
    expect(c.line).toBe('Left 4:21 PM · Harbor Foods DC · Load 48262');
  });
  it('5 · Stop logged: $10.50, no typed check mark', () => {
    const c = islandCopy(5, stop({ phase: 'logged', leave: t(16, 21) }), t(16, 24), defaultRules, place)!;
    expect(c.compact).toBe('$10');
    expect(c.action).toBeNull();
  });
});
