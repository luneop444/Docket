import { StyleSheet, View } from 'react-native';
import { clock, dur } from '../logic/format';
import { color } from '../theme/tokens';
import { T } from './ui';

export interface BarData {
  /** Minutes after midnight. */
  arrive: number;
  start: number;
  freeEnd: number;
  now: number;
}

/** A label's width as a share of the bar ("Mon 12:25 AM" is about a fifth): closer ticks would overlap. */
const TICK_ROOM = 0.22;

/**
 * The stop from arrival to now, so the wait before free time started is
 * visible, not hidden: faint (it isn't counted), then free time used in
 * grey, free time left as the track, and paid detention in lime. One continuous bar. Ticks mark
 * the clock times the segments change at. Every colour is a token.
 */
export function FreeBar({ d, time = clock, ended }: { d: BarData; time?: (m: number) => string; ended?: boolean }) {
  const early = Math.max(0, d.start - d.arrive);
  const from = Math.min(d.arrive, d.start);
  const used = Math.max(0, Math.min(d.now, d.freeEnd) - d.start);
  const left = Math.max(0, d.freeEnd - Math.max(d.now, d.start));
  const paid = Math.max(0, d.now - d.freeEnd);
  const end = Math.max(d.now, d.freeEnd);
  const span = Math.max(1, end - from);
  const share = (m: number) => (m - from) / span;

  // Both ends are labelled, so the bar says what it covers: on the left when it starts, on the
  // right when you left (still there, when free time ends). A lone "2:18 PM" in the middle didn't
  // say what the bar spans (Edward, 1 Dec). The times the colour changes at show between them
  // when they have room; the line above the bar already says how long past free time it ran.
  const last = ended ? d.now : end;
  const ticks: { m: number; align: 'start' | 'mid' | 'end' }[] = [{ m: early > 0 ? d.arrive : d.start, align: 'start' }];
  for (const m of [early > 0 ? d.start : null, d.freeEnd < last ? d.freeEnd : null]) {
    if (m === null) continue;
    const prev = share(ticks[ticks.length - 1].m);
    if (share(m) - prev >= TICK_ROOM && share(m) <= 1 - 2 * TICK_ROOM) ticks.push({ m, align: 'mid' });
  }
  ticks.push({ m: last, align: 'end' });

  // The figure above is read out in full, so the bar is hidden from screen readers.
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <View>
      <View style={styles.bar}>
        {early > 0 ? <View style={[styles.seg, styles.early, { flex: early }]} /> : null}
        {used > 0 ? <View style={[styles.seg, { flex: used, backgroundColor: color.free }]} /> : null}
        {left > 0 ? <View style={[styles.seg, { flex: left, backgroundColor: color.raise2 }]} /> : null}
        {paid > 0 ? <View style={[styles.seg, styles.paid, { flex: paid }]} /> : null}
      </View>
        {/* Over: a finish line at the end, so the bar reads as closed, not still filling (Edward, 1 Dec). */}
        {ended ? <View style={styles.finish} /> : null}
      </View>
      <View style={styles.ticks}>
        {ticks.map((t) => (
          <View key={`${t.align}-${t.m}`} style={[styles.tick, t.align === 'end' ? styles.tickEnd : { left: `${share(t.m) * 100}%` }]}>
            <T v="bodyTiny" c={color.sub} numberOfLines={1}>
              {time(t.m)}
            </T>
          </View>
        ))}
      </View>
      {early > 0 ? (
        <T v="bodySmall" c={color.sub}>
          {`Waited ${dur(early)} before free time`}
        </T>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // One bar, not pieces (Luna, 30 Nov): a single rounded track, the segments meet edge to edge.
  bar: { height: 8, flexDirection: 'row', borderRadius: 4, overflow: 'hidden', backgroundColor: color.raise2 },
  seg: { height: 8 },
  // Faint, not filled: time at the stop that free time and pay don't count.
  early: { backgroundColor: color.free, opacity: 0.35 },
  // Paid time in the app's lime, the same lime as the glow and the ring.
  paid: { backgroundColor: color.signal },
  ticks: { height: 16, marginTop: 6, marginBottom: 4 },
  tick: { position: 'absolute', top: 0 },
  tickEnd: { position: 'absolute', top: 0, right: 0 },
  finish: { position: 'absolute', right: 0, top: -4, width: 3, height: 16, borderRadius: 1.5, backgroundColor: color.ink },
});
