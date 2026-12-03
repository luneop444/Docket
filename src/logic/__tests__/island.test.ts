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
    expect(c.compact).toBe('1:58');
    expect(c.compactLime).toBe(false);
    expect(c.label).toBe('Free time left');
    expect([c.metaLabel, c.meta]).toEqual(['Pay starts', '4:00 PM']);
    expect(c.progress).toBeCloseTo(118 / 120);
    expect(c.action).toBeNull();
    expect(c.line).toBe('Then $30/hr · Harbor Foods DC · Load 48262');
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
  it('3 · Detention so far: $10.50 after 2:33 waited', () => {
    const c = islandCopy(3, stop({}), t(16, 21), defaultRules, place)!;
    expect(c.value).toBe('$10.50');
    expect([c.metaLabel, c.meta]).toEqual(['Waited', '2:33']);
    expect(c.line).toBe('$30/hr since 4:00 PM · Harbor Foods DC');
  });
  it('4 · Left: the compact island and the button both ask for the BOL', () => {
    const c = islandCopy(4, stop({ phase: 'left', leave: t(16, 21) }), t(16, 21), defaultRules, place)!;
    expect(c.compact).toBe('Snap BOL');
    expect(c.compactLime).toBe(true);
    expect(c.action).toBe('Snap your signed BOL');
    expect([c.metaLabel, c.meta]).toEqual(['Left', '4:21 PM']);
    expect(c.line).toBe('2:33 waited · Harbor Foods DC · Load 48262');
  });
  it('5 · Stop logged: "✓ $10.50"', () => {
    const c = islandCopy(5, stop({ phase: 'logged', leave: t(16, 21) }), t(16, 24), defaultRules, place)!;
    expect(c.compact).toBe('✓ $10.50');
    expect(c.action).toBeNull();
  });
});
