import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import { durShort } from '../logic/format';
import { tick } from '../logic/haptics';
import { color, type } from '../theme/tokens';
import { Tappable } from './Tappable';
import { Button } from './ui';

/**
 * Free time (Luna, 2 Dec): a field that shows the set time, like the pay field beside it. Tap it
 * and it opens into iPhone-Timer wheels (hours, minutes) inside the same squircle, ringed while
 * you're editing; Done sets it and closes it. Nothing is saved while the wheels turn, so "set"
 * and "still choosing" never look alike.
 *
 * Range: 0–4 hours. Free time at a dock is a contract number, almost always 1–3 hours (2 is the
 * common one); past 4 the clock would barely start inside a driving day, so a taller wheel only
 * adds scrolling. Minutes go in 5s: contracts say 2 hours or 90 minutes, never 2h 07m.
 */
const ROW = 40;
const SHOWN = 5;
const HOURS = [0, 1, 2, 3, 4];
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);
const MAX = 4 * 60 + 55;
const web = Platform.OS === 'web';

const snap = (m: number) => Math.min(MAX, Math.max(0, Math.round(m / 5) * 5));

export function FreeTimeInput({ value, onChange }: { value: number | null; onChange: (m: number) => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => snap(value ?? 120));
  const h = Math.floor(draft / 60);
  const m = draft % 60;

  const start = () => {
    setDraft(snap(value ?? 120));
    setOpen(true);
  };
  const done = () => {
    onChange(draft);
    setOpen(false);
  };

  return (
    <View style={[styles.field, open && styles.fieldOpen]}>
      <Tappable
        accessibilityRole="button"
        accessibilityLabel={open ? `Free time ${durShort(draft)}. Done` : value == null ? 'Set free time' : `Free time ${durShort(value)}. Change`}
        onPress={open ? done : start}
        give={1}
        style={styles.head}
      >
        <Text style={[styles.value, !open && value == null && styles.valueEmpty]}>
          {open ? durShort(draft) : value == null ? 'Not set' : durShort(value)}
        </Text>
        <Text style={styles.cue}>{open ? '' : value == null ? 'Set' : 'Change'}</Text>
      </Tappable>
      {open ? (
        <View style={styles.body}>
          <View style={styles.wheels}>
            <View pointerEvents="none" style={styles.band} />
            <Wheel items={HOURS} value={h} unit="hr" onChange={(nh) => setDraft((d) => nh * 60 + (d % 60))} />
            <Wheel items={MINUTES} value={m} unit="min" onChange={(nm) => setDraft((d) => Math.floor(d / 60) * 60 + nm)} />
            <LinearGradient pointerEvents="none" colors={[color.slab, color.photoClear]} style={[styles.fade, styles.fadeTop]} />
            <LinearGradient pointerEvents="none" colors={[color.photoClear, color.slab]} style={[styles.fade, styles.fadeBottom]} />
          </View>
          <Button label="Done" small onPress={done} style={styles.done} />
        </View>
      ) : null}
    </View>
  );
}

function Wheel({ items, value, unit, onChange }: { items: number[]; value: number; unit: string; onChange: (v: number) => void }) {
  const ref = useRef<ScrollViewInstance>(null);
  const index = Math.max(0, items.indexOf(value));
  const [at, setAt] = useState(index);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Open on the value.
  useEffect(() => {
    const id = setTimeout(() => ref.current?.scrollTo({ y: index * ROW, animated: false }), 0);
    return () => clearTimeout(id);
    // Only on open: while the finger turns it, the wheel leads and the value follows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clamp = (y: number) => Math.max(0, Math.min(items.length - 1, Math.round(y / ROW)));
  const pick = (y: number) => {
    const i = clamp(y);
    ref.current?.scrollTo({ y: i * ROW, animated: true });
    if (items[i] !== value) onChange(items[i]);
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    const i = clamp(y);
    if (i !== at) {
      setAt(i);
      tick();
    }
    // The web has no momentum-end event: settle once the scrolling stops.
    if (web) {
      if (settle.current) clearTimeout(settle.current);
      settle.current = setTimeout(() => pick(y), 120);
    }
  };
  const step = (d: number) => {
    const i = Math.max(0, Math.min(items.length - 1, index + d));
    setAt(i);
    ref.current?.scrollTo({ y: i * ROW, animated: true });
    onChange(items[i]);
  };

  return (
    <View
      style={styles.wheel}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={`Free time, ${unit === 'hr' ? 'hours' : 'minutes'}`}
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
        {items.map((n, i) => (
          <View key={n} style={[styles.row, web ? ({ scrollSnapAlign: 'center' } as object) : null]}>
            <Text style={[styles.num, i !== at && styles.numOff]}>{unit === 'min' ? String(n).padStart(2, '0') : n}</Text>
            <Text style={[styles.unit, i !== at && styles.unitOff]}>{unit}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  // Same squircle as the pay field; the ring is the same "you're editing this" ring.
  field: { borderRadius: 16, borderCurve: 'continuous', backgroundColor: color.slab, overflow: 'hidden' },
  fieldOpen: { boxShadow: `inset 0 0 0 2px ${color.ink}` },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 52, paddingHorizontal: 16 },
  value: { ...type.bodyStrong, color: color.ink, fontVariant: ['tabular-nums'] },
  valueEmpty: { color: color.sub },
  cue: { ...type.bodySmall, color: color.sub },
  body: { paddingHorizontal: 12, paddingBottom: 12 },
  wheels: { flexDirection: 'row', height: ROW * SHOWN },
  band: { position: 'absolute', left: 0, right: 0, top: ROW * 2, height: ROW, borderRadius: 12, borderCurve: 'continuous', backgroundColor: color.slab2 },
  wheel: { flex: 1, height: ROW * SHOWN },
  pad: { paddingVertical: ROW * 2 },
  row: { height: ROW, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  num: { ...type.numberS, color: color.ink, fontVariant: ['tabular-nums'], minWidth: 30, textAlign: 'right' },
  numOff: { color: color.sub },
  unit: { ...type.bodyStrong, color: color.ink, minWidth: 34 },
  unitOff: { color: color.photoClear },
  fade: { position: 'absolute', left: 0, right: 0, height: ROW * 1.6 },
  fadeTop: { top: 0 },
  fadeBottom: { bottom: 0 },
  done: { marginTop: 12, alignSelf: 'stretch' },
});
