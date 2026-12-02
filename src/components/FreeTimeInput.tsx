import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { durShort } from '../logic/format';
import { tick } from '../logic/haptics';
import { color, type } from '../theme/tokens';

/**
 * Free time (Luna, 2 Dec). The field is the wheel's chosen row: "2 hr 00 min", laid out exactly
 * as the wheels lay it out. Tap it and the field itself opens into the wheels, pushing the page
 * down; tap the chosen row again (or another row, which turns to it first) to set it, and it
 * closes back up. Nothing floats over the page, and nothing is saved while the wheels turn.
 *
 * Range (researched, 2 Dec): detention free time on a live load is a contract number, 2 hours
 * by far the most common, 1–3 hours the usual span. Dropped trailers get days, but that's the
 * trailer waiting, not the driver, so it isn't timed here. Hours 0–4 covers every live-load
 * contract with room to spare. Minutes in 15s: contracts say 1, 2, 2½ hours or 90 minutes.
 */
const ROW = 52;
const SHOWN = 5;
const OPEN_H = ROW * SHOWN;
const HOURS = [0, 1, 2, 3, 4];
const MINUTES = [0, 15, 30, 45];
const STEP = 15;
const MAX = 4 * 60 + 45;
const web = Platform.OS === 'web';
/** How strongly a row shows, by its distance from the chosen row. */
const FADE = [1, 0.5, 0.2];

const snap = (m: number) => Math.min(MAX, Math.max(0, Math.round(m / STEP) * STEP));
const pad = (n: number) => String(n).padStart(2, '0');

export function FreeTimeInput({ value, onChange }: { value: number | null; onChange: (m: number) => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => snap(value ?? 120));
  const [grow] = useState(() => new Animated.Value(0));
  const shown = value == null ? null : snap(value);

  const animate = (to: 0 | 1, done?: () => void) =>
    Animated.timing(grow, { toValue: to, duration: to ? 260 : 200, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(done);

  const start = () => {
    setDraft(snap(value ?? 120));
    setOpen(true);
    tick();
    animate(1);
  };
  const set = (m = draft) => {
    onChange(m);
    tick();
    animate(0, () => setOpen(false));
  };

  // The field grows to the wheels' height and pushes the page down; the chosen row slides to the
  // middle as it opens, and back to the top as it closes.
  const height = grow.interpolate({ inputRange: [0, 1], outputRange: [ROW, OPEN_H] });
  const inner = grow.interpolate({ inputRange: [0, 1], outputRange: [-(OPEN_H - ROW) / 2, 0] });

  return (
    <View>
      <Animated.View style={[styles.field, open && styles.fieldOpen, { height }]}>
        {open ? (
          <Animated.View style={[styles.inner, { top: inner }]}>
            <View pointerEvents="none" style={styles.band} />
            <View style={styles.wheels}>
              <Wheel
                items={HOURS}
                value={Math.floor(draft / 60)}
                unit="hr"
                onChange={(nh) => setDraft((d) => nh * 60 + (d % 60))}
                onSet={() => set()}
              />
              <Wheel
                items={MINUTES}
                value={draft % 60}
                unit="min"
                onChange={(nm) => setDraft((d) => Math.floor(d / 60) * 60 + nm)}
                onSet={() => set()}
              />
            </View>
            <LinearGradient pointerEvents="none" colors={[color.slab, color.photoClear]} style={[styles.fade, styles.fadeTop]} />
            <LinearGradient pointerEvents="none" colors={[color.photoClear, color.slab]} style={[styles.fade, styles.fadeBottom]} />
          </Animated.View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={shown == null ? 'Free time, not set. Set' : `Free time ${durShort(shown)}. Change`}
            onPress={start}
            style={styles.closed}
          >
            <Columns h={shown == null ? null : Math.floor(shown / 60)} m={shown == null ? null : shown % 60} />
          </Pressable>
        )}
      </Animated.View>
      {open ? (
        <Text style={styles.hint}>Tap the outlined time to set it</Text>
      ) : shown == null ? (
        <Text style={styles.hint}>Tap to set</Text>
      ) : null}
    </View>
  );
}

/** "2 hr 00 min" in the same two columns the wheels use, so opening them doesn't shift a thing. */
function Columns({ h, m }: { h: number | null; m: number | null }) {
  const off = h == null;
  return (
    <View style={styles.wheels}>
      <View style={[styles.row, styles.col]}>
        <Text style={[styles.num, off && styles.numOff]}>{h ?? '–'}</Text>
        <Text style={[styles.unit, off && styles.numOff]}>hr</Text>
      </View>
      <View style={[styles.row, styles.col]}>
        <Text style={[styles.num, off && styles.numOff]}>{m == null ? '––' : pad(m)}</Text>
        <Text style={[styles.unit, off && styles.numOff]}>min</Text>
      </View>
    </View>
  );
}

function Wheel({
  items,
  value,
  unit,
  onChange,
  onSet,
}: {
  items: number[];
  value: number;
  unit: string;
  onChange: (v: number) => void;
  onSet: () => void;
}) {
  const ref = useRef<ScrollViewInstance>(null);
  const index = Math.max(0, items.indexOf(value));
  const [at, setAt] = useState(index);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Open on the value; after that the finger leads and the value follows.
  useEffect(() => {
    const id = setTimeout(() => ref.current?.scrollTo({ y: index * ROW, animated: false }), 0);
    return () => clearTimeout(id);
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
  const go = (i: number) => {
    setAt(i);
    ref.current?.scrollTo({ y: i * ROW, animated: true });
    onChange(items[i]);
  };
  const step = (d: number) => go(Math.max(0, Math.min(items.length - 1, index + d)));

  return (
    <View
      style={styles.col}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={`Free time, ${unit === 'hr' ? 'hours' : 'minutes'}`}
      accessibilityValue={{ text: `${value} ${unit}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, { name: 'activate', label: 'Set' }]}
      onAccessibilityAction={(e) => {
        const n = e.nativeEvent.actionName;
        if (n === 'activate') onSet();
        else step(n === 'increment' ? 1 : -1);
      }}
    >
      <ScrollView
        ref={ref}
        style={[styles.scroller, web ? ({ scrollSnapType: 'y mandatory' } as object) : null]}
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
      >
        {items.map((n, i) => (
          // Tap the chosen row to set it; tap another to turn to it.
          <Pressable
            key={n}
            onPress={() => (i === at ? onSet() : go(i))}
            style={[styles.row, { opacity: FADE[Math.abs(i - at)] ?? 0 }, web ? ({ scrollSnapAlign: 'center', transition: 'opacity 120ms' } as object) : null]}
          >
            <Text style={styles.num}>{unit === 'min' ? pad(n) : n}</Text>
            <Text style={[styles.unit, i !== at && styles.unitOff]}>{unit}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  // Same squircle and height as the pay field; it grows in place when opened.
  field: { borderRadius: 16, borderCurve: 'continuous', backgroundColor: color.slab, overflow: 'hidden' },
  fieldOpen: { borderRadius: 20 },
  closed: { height: ROW },
  inner: { position: 'absolute', left: 0, right: 0, height: OPEN_H },
  hint: { ...type.bodyTiny, color: color.sub, marginTop: 6 },
  // The chosen row, ringed while you edit.
  band: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: (OPEN_H - ROW) / 2,
    height: ROW,
    borderRadius: 16,
    borderCurve: 'continuous',
    backgroundColor: color.slab2,
    boxShadow: `inset 0 0 0 2px ${color.ink}`,
  },
  wheels: { flexDirection: 'row', height: '100%' },
  col: { flex: 1 },
  scroller: { height: OPEN_H },
  pad: { paddingVertical: (OPEN_H - ROW) / 2 },
  row: { height: ROW, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  num: { ...type.numberS, color: color.ink, fontVariant: ['tabular-nums'], minWidth: 30, textAlign: 'right' },
  numOff: { color: color.sub },
  unit: { ...type.bodyStrong, color: color.ink, minWidth: 34 },
  unitOff: { color: color.photoClear },
  fade: { position: 'absolute', left: 0, right: 0, height: ROW * 1.2 },
  fadeTop: { top: 0 },
  fadeBottom: { bottom: 0 },
});
