import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { tick } from '../logic/haptics';
import { color, type } from '../theme/tokens';
import { Button } from './ui';

/**
 * Free time (Luna, 2 Dec). The field is the wheel's chosen row: "2 hr 00 min", laid out exactly
 * as the wheels lay it out. Tap it and it opens in place, pushing the page down: the field stays
 * the one solid surface (ringed while you edit), and the other numbers turn on a drum above and
 * below it, tilting and fading into the page like the iPhone's wheels. Done (or a tap on the
 * ringed time) sets it and closes it. Nothing is saved while the wheels turn.
 *
 * Range (researched, 2 Dec): detention free time on a live load is a contract number, 2 hours
 * by far the most common, 1–3 hours the usual span. Dropped trailers get days, but that's the
 * trailer waiting, not the driver, so it isn't timed here. Hours 0–4 covers every live-load
 * contract with room to spare. Minutes in 15s: contracts say 1, 2, 2½ hours or 90 minutes.
 */
const ROW = 52;
/**
 * The drum, measured off the iPhone Timer (Luna's screenshot, 2 Dec): rows sit 22° apart on a
 * cylinder, so from the middle the gaps run 55 → 47 → 32 pt (sin 22°, 44°, 66° of the radius)
 * and each row flattens by cos of its angle. Three rows show each side of the chosen one.
 */
const STEP_DEG = 22;
const RADIUS = ROW / Math.sin((STEP_DEG * Math.PI) / 180);
const OPEN_H = 2 * Math.round(RADIUS * Math.sin((3.4 * STEP_DEG * Math.PI) / 180) + ROW / 4);
/** Places along the drum, in rows from the middle, that each row's look is worked out at. */
const SPOTS = [4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5, 0, -0.5, -1, -1.5, -2, -2.5, -3, -3.5, -4];
const rad = (d: number) => (Math.min(89, Math.abs(d) * STEP_DEG) * Math.PI) / 180;
/** Screen offset from where the scroll list puts the row to where the drum shows it. */
const DRUM_Y = SPOTS.map((d) => Math.sign(d) * RADIUS * Math.sin(rad(d)) - d * ROW);
const DRUM_TILT = SPOTS.map((d) => `${-Math.sign(d) * Math.min(89, Math.abs(d) * STEP_DEG)}deg`);
/** The chosen row is full white; the rest are grey and dim as they turn away, gone past three. */
const DRUM_FADE = SPOTS.map((d) => (d === 0 ? 1 : Math.abs(d) > 3.6 ? 0 : 0.55 * Math.cos(rad(d)) + (Math.abs(d) < 1 ? 0.45 * (1 - Math.abs(d)) : 0)));
const HOURS = [0, 1, 2, 3, 4];
const MINUTES = [0, 15, 30, 45];
const STEP = 15;
const MAX = 4 * 60 + 45;
const web = Platform.OS === 'web';

const snap = (m: number) => Math.min(MAX, Math.max(0, Math.round(m / STEP) * STEP));
const pad = (n: number) => String(n).padStart(2, '0');

export function FreeTimeInput({ value, onChange }: { value: number | null; onChange: (m: number) => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => snap(value ?? 120));
  const [grow] = useState(() => new Animated.Value(0));
  const shown = value == null ? null : snap(value);

  const animate = (to: 0 | 1, done?: () => void) =>
    Animated.timing(grow, { toValue: to, duration: to ? 280 : 220, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(done);

  const start = () => {
    setDraft(snap(value ?? 120));
    setOpen(true);
    tick();
    animate(1);
  };
  const set = () => {
    onChange(draft);
    tick();
    animate(0, () => setOpen(false));
  };

  // The space grows to the wheels' height and pushes the page down; the chosen row slides to the
  // middle as it opens and back as it closes, and the drum fades in around it.
  const height = grow.interpolate({ inputRange: [0, 1], outputRange: [ROW, OPEN_H] });
  const inner = grow.interpolate({ inputRange: [0, 1], outputRange: [-(OPEN_H - ROW) / 2, 0] });
  const drum = grow.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 0.2, 1] });

  return (
    <View>
      <Animated.View style={[styles.space, { height }]}>
        {open ? (
          <Animated.View style={[styles.inner, { top: inner }]}>
            <View pointerEvents="none" style={styles.band} />
            <Animated.View style={[styles.wheels, { opacity: drum }]}>
              <Wheel items={HOURS} value={Math.floor(draft / 60)} unit="hr" onChange={(nh) => setDraft((d) => nh * 60 + (d % 60))} onSet={set} />
              <Wheel items={MINUTES} value={draft % 60} unit="min" onChange={(nm) => setDraft((d) => Math.floor(d / 60) * 60 + nm)} onSet={set} />
            </Animated.View>
          </Animated.View>
        ) : (
          <Pressable
            accessibilityRole="button"
            // The name holds the words shown, "1 hr 00 min" (WCAG 2.5.3); what tapping does is the hint.
            accessibilityLabel={shown == null ? 'Free time, not set' : `Free time, ${Math.floor(shown / 60)} hr ${pad(shown % 60)} min`}
            accessibilityHint={shown == null ? 'Set it' : 'Change it'}
            onPress={start}
            style={styles.closed}
          >
            <Columns h={shown == null ? null : Math.floor(shown / 60)} m={shown == null ? null : shown % 60} />
          </Pressable>
        )}
      </Animated.View>
      {open ? (
        <Animated.View style={[styles.doneRow, { opacity: drum }]}>
          <Button label="Done" small onPress={set} />
        </Animated.View>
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
  const [y] = useState(() => new Animated.Value(index * ROW));
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Open on the value; after that the finger leads and the value follows.
  useEffect(() => {
    const id = setTimeout(() => ref.current?.scrollTo({ y: index * ROW, animated: false }), 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clamp = (v: number) => Math.max(0, Math.min(items.length - 1, Math.round(v / ROW)));
  const pick = (v: number) => {
    const i = clamp(v);
    ref.current?.scrollTo({ y: i * ROW, animated: true });
    if (items[i] !== value) onChange(items[i]);
  };
  const follow = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const v = e.nativeEvent.contentOffset.y;
    y.setValue(v);
    const i = clamp(v);
    if (i !== at) {
      setAt(i);
      tick();
    }
    // The web has no momentum-end event: settle once the scrolling stops.
    if (web) {
      if (settle.current) clearTimeout(settle.current);
      settle.current = setTimeout(() => pick(v), 120);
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
      <Animated.ScrollView
        ref={ref}
        style={[styles.scroller, web ? ({ scrollSnapType: 'y mandatory' } as object) : null]}
        showsVerticalScrollIndicator={false}
        snapToInterval={ROW}
        decelerationRate="fast"
        onScroll={follow}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(e) => pick(e.nativeEvent.contentOffset.y)}
        onScrollEndDrag={(e) => {
          if (!e.nativeEvent.velocity || Math.abs(e.nativeEvent.velocity.y) < 0.05) pick(e.nativeEvent.contentOffset.y);
        }}
        contentContainerStyle={styles.pad}
      >
        {items.map((n, i) => {
          // Where this row sits on the drum: 0 at the ring, ±1 a row away, ±2 at the edge.
          // Where this row sits on the drum follows the scroll: d rows below the middle.
          const r = SPOTS.map((d) => (i - d) * ROW);
          const drumY = y.interpolate({ inputRange: r, outputRange: DRUM_Y, extrapolate: 'clamp' });
          const tilt = y.interpolate({ inputRange: r, outputRange: DRUM_TILT, extrapolate: 'clamp' });
          const fade = y.interpolate({ inputRange: r, outputRange: DRUM_FADE, extrapolate: 'clamp' });
          return (
            // Tap the chosen row to set it; tap another to turn to it.
            <Pressable key={n} onPress={() => (i === at ? onSet() : go(i))} style={web ? ({ scrollSnapAlign: 'center' } as object) : null}>
              <Animated.View
                style={[styles.row, { opacity: fade, transform: [{ perspective: 1200 }, { translateY: drumY }, { rotateX: tilt }] }]}
              >
                <Text style={styles.num}>{unit === 'min' ? pad(n) : n}</Text>
                <Text style={[styles.unit, i !== at && styles.unitOff]}>{unit}</Text>
              </Animated.View>
            </Pressable>
          );
        })}
      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  space: { overflow: 'hidden' },
  // Closed, it's the pay field's squircle.
  closed: { height: ROW, borderRadius: 16, borderCurve: 'continuous', backgroundColor: color.slab },
  inner: { position: 'absolute', left: 0, right: 0, height: OPEN_H },
  hint: { ...type.bodyTiny, color: color.sub, marginTop: 6 },
  // The field, staying the one surface while it's open, ringed while you edit.
  band: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: (OPEN_H - ROW) / 2,
    height: ROW,
    borderRadius: 16,
    borderCurve: 'continuous',
    backgroundColor: color.slab,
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
  doneRow: { marginTop: 8 },
});
