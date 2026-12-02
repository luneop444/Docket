import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import { tick } from '../logic/haptics';
import { color, type } from '../theme/tokens';
import { T } from './ui';

/**
 * Free time as the iPhone Timer's wheels (Luna, 2 Dec): hours and minutes, no seconds. Any
 * length, one flick each. Snaps to a row, ticks as it passes one, and VoiceOver can swipe each
 * wheel up and down. `value` is null until the driver gives it: the wheels sit at 2h 00m, dimmed,
 * and the first turn sets it.
 */
const ROW = 40;
const SHOWN = 5;
const HOURS = Array.from({ length: 13 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);
const web = Platform.OS === 'web';

export function FreeTimeInput({ value, onChange }: { value: number | null; onChange: (m: number) => void }) {
  const shown = value ?? 120;
  const h = Math.min(12, Math.floor(shown / 60));
  const m = shown % 60;
  return (
    <View>
      <View style={styles.wheels}>
        <View pointerEvents="none" style={styles.band} />
        <Wheel items={HOURS} value={h} unit="hours" dim={value == null} onChange={(nh) => onChange(nh * 60 + m)} />
        <Wheel items={MINUTES} value={m} unit="min" dim={value == null} onChange={(nm) => onChange(h * 60 + nm)} />
        <LinearGradient pointerEvents="none" colors={[color.canvas, color.photoClear]} style={[styles.fade, styles.fadeTop]} />
        <LinearGradient pointerEvents="none" colors={[color.photoClear, color.canvas]} style={[styles.fade, styles.fadeBottom]} />
      </View>
      {value == null ? <T v="bodyTiny" style={styles.hint}>Scroll to your free time</T> : null}
    </View>
  );
}

function Wheel({ items, value, unit, dim, onChange }: { items: number[]; value: number; unit: string; dim: boolean; onChange: (v: number) => void }) {
  const ref = useRef<ScrollViewInstance>(null);
  const [at, setAt] = useState(value);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const moved = useRef(false);

  // Start on the value, and follow it when it changes from outside (not while the finger turns it).
  useEffect(() => {
    const id = setTimeout(() => ref.current?.scrollTo({ y: value * ROW, animated: false }), 0);
    return () => clearTimeout(id);
  }, [value]);

  const pick = (y: number) => {
    const i = Math.max(0, Math.min(items.length - 1, Math.round(y / ROW)));
    ref.current?.scrollTo({ y: i * ROW, animated: true });
    if (items[i] !== value || moved.current) onChange(items[i]);
    moved.current = false;
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    const i = Math.max(0, Math.min(items.length - 1, Math.round(y / ROW)));
    if (i !== at) {
      setAt(i);
      moved.current = true;
      tick();
    }
    // The web has no momentum-end event: settle once the scrolling stops.
    if (web) {
      if (settle.current) clearTimeout(settle.current);
      settle.current = setTimeout(() => pick(y), 120);
    }
  };
  const step = (d: number) => {
    const i = Math.max(0, Math.min(items.length - 1, items.indexOf(value) + d));
    onChange(items[i]);
  };

  return (
    <View
      style={styles.wheel}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={`Free time, ${unit}`}
      accessibilityValue={{ text: `${value} ${unit}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
    >
      <ScrollView
        ref={ref}
        showsVerticalScrollIndicator={false}
        snapToInterval={ROW}
        decelerationRate="fast"
        onScroll={onScroll}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(e) => pick(e.nativeEvent.contentOffset.y)}
        onScrollEndDrag={(e) => {
          if (!e.nativeEvent.velocity || Math.abs(e.nativeEvent.velocity.y) < 0.05) pick(e.nativeEvent.contentOffset.y);
        }}
        contentContainerStyle={styles.pad}
        style={web ? ({ scrollSnapType: 'y mandatory' } as object) : undefined}
      >
        {items.map((n) => (
          <View key={n} style={[styles.row, web ? ({ scrollSnapAlign: 'center' } as object) : null]}>
            <Text style={[styles.num, (dim || n !== at) && styles.numOff]}>{n}</Text>
            {n === at ? <Text style={[styles.unit, dim && styles.numOff]}>{unit}</Text> : <Text style={styles.unitGhost}>{unit}</Text>}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wheels: { flexDirection: 'row', height: ROW * SHOWN, marginTop: 6 },
  // The band across both wheels that marks the chosen row, like the iPhone's.
  band: { position: 'absolute', left: 0, right: 0, top: ROW * 2, height: ROW, borderRadius: 12, borderCurve: 'continuous', backgroundColor: color.slab },
  wheel: { flex: 1, height: ROW * SHOWN },
  pad: { paddingVertical: ROW * 2 },
  row: { height: ROW, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  num: { ...type.numberS, color: color.ink, fontVariant: ['tabular-nums'], minWidth: 30, textAlign: 'right' },
  numOff: { color: color.sub },
  unit: { ...type.bodyStrong, color: color.ink, minWidth: 48 },
  unitGhost: { ...type.bodyStrong, color: color.photoClear, minWidth: 48 },
  fade: { position: 'absolute', left: 0, right: 0, height: ROW * 1.6 },
  fadeTop: { top: 0 },
  fadeBottom: { bottom: 0 },
  hint: { textAlign: 'center', marginTop: 4 },
});
