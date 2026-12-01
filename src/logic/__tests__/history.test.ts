import { describe, expect, it } from '@jest/globals';
import { defaultRules } from '../detention';
import { historyText, stopRows } from '../export';
import { dayLabel, payWeeks, placesFrom, toLogged, tooLong, upsert, weekLabel, weekStart, type LoggedStop } from '../history';
import { loadNo } from '../sampleData';
import { claimText, weekTotals } from '../settlement';
import { freshStop, startLiveStop } from '../stop';

const at = (month: number, day: number, h = 9, m = 0) => new Date(2026, month, day, h, m).getTime();

function logged(ms: number, waitMin: number, place = 'Walmart DC 6094', load = '77120'): LoggedStop {
  const st = startLiveStop(ms, 0);
  return toLogged({ ...st, phase: 'logged', appt: st.arrive!, leave: st.arrive! + waitMin }, place, load)!;
}

describe('weeks', () => {
  it('start on Monday', () => {
    // Thu Nov 12 2026 → Mon Nov 9; Sun Nov 15 still belongs to Nov 9; Mon Nov 16 starts a new week.
    expect(weekStart(at(10, 12))).toBe(at(10, 9, 0));
    expect(weekStart(at(10, 15, 23))).toBe(at(10, 9, 0));
    expect(weekStart(at(10, 16, 1))).toBe(at(10, 16, 0));
    expect(weekLabel(at(10, 9, 0))).toBe('Week of Nov 9');
    expect(dayLabel(at(10, 12))).toBe('Thu Nov 12');
  });
});

describe('toLogged', () => {
  it('keeps only finished live stops', () => {
    expect(toLogged(freshStop(), 'X', '')).toBeNull();
    const st = startLiveStop(at(10, 12, 14), 14 * 60);
    expect(toLogged(st, 'X', '')).toBeNull(); // still at the dock
    const e = toLogged({ ...st, leave: 17 * 60, phase: 'logged' }, 'Walmart', '9')!;
    expect(e).toMatchObject({ id: String(at(10, 12, 14)), place: 'Walmart', load: '9', arrive: 14 * 60, leave: 17 * 60 });
  });

  it('upserts by id, newest first', () => {
    const a = logged(at(10, 10), 60);
    const b = logged(at(10, 12), 60);
    const h = upsert(upsert([], a), b);
    expect(h.map((x) => x.id)).toEqual([b.id, a.id]);
    const fixed = { ...a, leave: a.leave + 30 };
    expect(upsert(h, fixed)).toEqual([b, fixed]);
  });
});

describe('payWeeks', () => {
  it('has no weeks until something is logged (no made-up week)', () => {
    expect(payWeeks([])).toEqual([]);
  });

  it('groups logged stops into weeks, newest week first, oldest stop first', () => {
    const h = [logged(at(10, 12), 200), logged(at(10, 10), 90), logged(at(10, 3), 300)].reduce(upsert, [] as LoggedStop[]);
    const weeks = payWeeks(h);
    expect(weeks.map((w) => w.label)).toEqual(['Week of Nov 9', 'Week of Nov 2']);
    expect(weeks[0].loads.map((l) => l.day)).toEqual(['Tue Nov 10', 'Thu Nov 12']);
  });

  it('feeds the settlement check and the message', () => {
    const e = logged(at(10, 12), 200); // 2h free, 80m paid at $30/hr = $40
    const [w] = payWeeks([e]);
    const t = weekTotals(w.loads, defaultRules, { [e.id]: { m: 'none' } });
    expect(t.expected).toBeCloseTo(40);
    expect(t.short).toBeCloseTo(40);
    const msg = claimText(t, defaultRules, w.label);
    expect(msg).toContain('week of Nov 9');
    expect(msg).toContain('Load 77120, Walmart DC 6094 (Thu Nov 12)');
  });

  it('leaves out the load number when none was entered', () => {
    const [w] = payWeeks([logged(at(10, 12), 200, 'Acme', '')]);
    expect(loadNo(w.loads[0])).toBe('');
    const t = weekTotals(w.loads, defaultRules, { [w.loads[0].id]: { m: 'none' } });
    expect(claimText(t, defaultRules, w.label)).toContain(':\n\nAcme (Thu Nov 12)');
  });
});

describe('stops that ran past a day', () => {
  // 104h 09m: "I left" never tapped (Edward, 30 Nov).
  const stuck = logged(at(10, 20, 8), 104 * 60 + 9, 'Js', '9');
  const day = logged(at(10, 21, 8), 24 * 60);

  it('are flagged past 24 hours, not at 24', () => {
    expect(tooLong(stuck)).toBe(true);
    expect(tooLong(day)).toBe(false);
  });

  it('are left out of the places summary until fixed', () => {
    expect(placesFrom([stuck], defaultRules)).toEqual([]);
    const places = placesFrom([stuck, logged(at(10, 22, 8), 90, 'Js', '10')], defaultRules);
    expect(places).toEqual([expect.objectContaining({ name: 'Js', visits: 1, wait: 90 })]);
  });

  it('owe nothing in the exported record', () => {
    const [row] = stopRows([stuck], defaultRules);
    expect(row).toMatchObject({ long: true, owed: 0, paidMin: 0 });
    expect(historyText([stuck], defaultRules, null)).toContain('Leave time not confirmed, not counted.');
  });
});

describe('places', () => {
  it('sorts by visits and takes the middle wait', () => {
    const hs = [logged(at(10, 2), 30, 'A'), logged(at(10, 3), 90, 'A'), logged(at(10, 4), 600, 'A'), logged(at(10, 5), 45, 'B')];
    const [a, b] = placesFrom(hs, defaultRules);
    expect(a).toMatchObject({ name: 'A', visits: 3, wait: 90 });
    expect(b).toMatchObject({ name: 'B', visits: 1, wait: 45 });
    // Two stops: halfway between them, not the longer one.
    expect(placesFrom([logged(at(10, 2), 60, 'C'), logged(at(10, 3), 120, 'C')], defaultRules)[0].wait).toBe(90);
  });
});
