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
    expect(c.compact).toBe('1:58:00');
    expect(c.compactLime).toBe(false);
    expect(c.label).toBe('Free time left');
    expect([c.metaLabel, c.meta]).toEqual(['Then', '$30/hr']);
    expect(c.progress).toBeCloseTo(118 / 120);
    expect(c.action).toBeNull();
    expect(c.line).toBe('Harbor Foods DC · Load 48262');
  });
  it('1 · the sideways timeline: arrived done, free time filling, detention next', () => {
    const c = islandCopy(1, stop({ checkin: t(13, 55) }), t(15, 0), defaultRules, place)!;
    expect(c.steps.map((x) => [x.label, x.time, x.state])).toEqual([
      ['Arrived', '1:48 PM', 'done'],
      ['Checked in', '1:55 PM', 'done'],
      ['Pay starts', '4:00 PM', 'next'],
      ['Detention', '', 'next'],
    ]);
    expect(c.segs[1].fill).toBeCloseTo(0.5);
    expect(c.segs[2]).toEqual({ fill: 0, lime: true });
  });
  it('1 · under an hour, the countdown reads as iOS draws it', () => {
    expect(islandCopy(1, stop({}), t(15, 2), defaultRules, place)!.compact).toBe('58:00');
  });
  it('1 · the bar is empty once free time is used up', () => {
    expect(islandCopy(1, stop({}), t(16, 0), defaultRules, place)!.progress).toBe(0);
  });
  it('2 · Detention started: $0.00 in lime, no bar', () => {
    const c = islandCopy(2, stop({}), t(16, 0), defaultRules, place)!;
    expect(c.compact).toBe('$0.00');
    expect(c.compactLime).toBe(true);
    expect(c.label).toBe('Detention started');
    expect(c.progress).toBeNull();
  });
  it('3 · Detention so far: $10.50, 21m of it paid', () => {
    const c = islandCopy(3, stop({}), t(16, 21), defaultRules, place)!;
    expect(c.value).toBe('$10.50');
    // One duration on the card (the timeline's); the fact on the right is the rate.
    expect([c.metaLabel, c.meta]).toEqual(['Rate', '$30/hr']);
    expect(c.line).toBe('Harbor Foods DC · Load 48262');
    // Never tapped "I checked in": skipped, not missing. Detention is now, with its running time.
    expect(c.steps[1].state).toBe('skipped');
    expect([c.steps[3].time, c.steps[3].state]).toEqual(['21m', 'now']);
  });
  it('4 · Left: the compact island and the button both ask for the BOL', () => {
    const c = islandCopy(4, stop({ phase: 'left', leave: t(16, 21) }), t(16, 21), defaultRules, place)!;
    expect(c.compact).toBe('BOL');
    expect(c.compactLime).toBe(true);
    expect(c.action).toBe('Add your BOL');
    expect([c.metaLabel, c.meta]).toEqual(['Waited', '2h 33m']);
    expect(c.line).toBe('Left 4:21 PM · Harbor Foods DC · Load 48262');
  });
  it('5 · Stop logged: $10.50, no typed check mark', () => {
    const c = islandCopy(5, stop({ phase: 'logged', leave: t(16, 21) }), t(16, 24), defaultRules, place)!;
    expect(c.compact).toBe('$10.50');
    expect(c.action).toBeNull();
  });
});
