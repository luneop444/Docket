import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { tick } from '../logic/haptics';
import { color, type } from '../theme/tokens';

/**
 * The iPhone-style drum both wheels in Docket use: free time in onboarding and the times in
 * "Your times" (Edward, 3 Dec: "like we did for onboarding"). Measured off the iPhone Timer
 * (Luna's screenshot, 2 Dec): rows sit 22° apart on a cylinder, so from the middle the gaps run
 * 55 → 47 → 32 pt (sin 22°, 44°, 66° of the radius) and each row flattens by cos of its angle.
 * Three rows show each side of the chosen one.
 */
export const DRUM_ROW = 52;
const STEP_DEG = 22;
const RADIUS = DRUM_ROW / Math.sin((STEP_DEG * Math.PI) / 180);
/** The open drum's height: three rows either side, the outer ones nearly edge-on. */
export const DRUM_H = 2 * Math.round(RADIUS * Math.sin((3.4 * STEP_DEG * Math.PI) / 180) + DRUM_ROW / 4);
/** Places along the drum, in rows from the middle, that each row's look is worked out at. */
const SPOTS = [4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5, 0, -0.5, -1, -1.5, -2, -2.5, -3, -3.5, -4];
const rad = (d: number) => (Math.min(89, Math.abs(d) * STEP_DEG) * Math.PI) / 180;
/** Screen offset from where the scroll list puts the row to where the drum shows it. */
const DRUM_Y = SPOTS.map((d) => Math.sign(d) * RADIUS * Math.sin(rad(d)) - d * DRUM_ROW);
const DRUM_TILT = SPOTS.map((d) => `${-Math.sign(d) * Math.min(89, Math.abs(d) * STEP_DEG)}deg`);
/** The chosen row is full white; the rest are grey and dim as they turn away, gone past three. */
const DRUM_FADE = SPOTS.map((d) =>
  d === 0 ? 1 : Math.abs(d) > 3.6 ? 0 : 0.55 * Math.cos(rad(d)) + (Math.abs(d) < 1 ? 0.45 * (1 - Math.abs(d)) : 0),
);

const web = Platform.OS === 'web';

/**
 * Keyboard focus on a drum rings its chosen row, the part that changes. A ring round the whole
 * column ran the drum's full height and was cut into two bare lines wherever a window shows
 * only its middle (the watch).
 */
const DRUM_FOCUS_CSS = `[data-drum]:focus-visible{outline:none}[data-drum]:focus-visible::after{content:'';position:absolute;left:2px;right:2px;top:calc(50% - ${DRUM_ROW / 2}px);height:${DRUM_ROW}px;box-sizing:border-box;border:2px solid #fff;border-radius:16px;pointer-events:none}`;
if (web && typeof document !== 'undefined' && !document.getElementById('drum-focus')) {
  const tag = document.createElement('style');
  tag.id = 'drum-focus';
  tag.textContent = DRUM_FOCUS_CSS;
  document.head.appendChild(tag);
}

/**
 * The band the chosen row sits in: a plain fill, as iOS's own picker. No ring: the chosen row is
 * already told apart (centred, full white while the rest dim), a white ring in this app means a
 * selected option (it read as a second choice next to one), and in Your times the lit pill
 * already shows what's being edited.
 */
export function DrumBand({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View pointerEvents="none" style={[styles.band, style]} />;
}

/**
 * One turning column. `labels` are what each row shows; `index` the chosen one. `unit`, if
 * given, sits after the number ("hr", "min") and dims on rows that aren't chosen.
 */
export function DrumColumn({
  labels,
  index,
  unit,
  onChange,
  onSet,
  label,
  valueText,
  flex = 1,
}: {
  labels: string[];
  index: number;
  unit?: string;
  onChange: (i: number) => void;
  onSet: () => void;
  /** What the column is, for VoiceOver ("Arrived, hour"). */
  label: string;
  /** The chosen value in words ("11 AM"). */
  valueText: string;
  flex?: number;
}) {
  const ref = useRef<ScrollViewInstance>(null);
  const [at, setAt] = useState(index);
  const [y] = useState(() => new Animated.Value(index * DRUM_ROW));
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Open on the value; after that the finger leads and the value follows.
  useEffect(() => {
    const id = setTimeout(() => ref.current?.scrollTo({ y: index * DRUM_ROW, animated: false }), 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The value can move from outside (another column clamps it): follow without a jump.
  useEffect(() => {
    // The scroll's own events then move `at` along.
    if (index === at) return;
    ref.current?.scrollTo({ y: index * DRUM_ROW, animated: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const clamp = (v: number) => Math.max(0, Math.min(labels.length - 1, Math.round(v / DRUM_ROW)));
  const pick = (v: number) => {
    const i = clamp(v);
    ref.current?.scrollTo({ y: i * DRUM_ROW, animated: true });
    if (i !== index) onChange(i);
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
    ref.current?.scrollTo({ y: i * DRUM_ROW, animated: true });
    onChange(i);
  };
  const step = (d: number) => go(Math.max(0, Math.min(labels.length - 1, index + d)));
  const stepRef = useRef(step);
  useEffect(() => {
    stepRef.current = step;
  });
  const box = useRef<ComponentRef<typeof View>>(null);
  // On the web the column is one slider: Tab lands on it, not on each of its rows, and the
  // up and down arrows turn it a row at a time, as a native picker does.
  useEffect(() => {
    if (!web) return;
    const el = box.current as unknown as HTMLElement | null;
    if (!el) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      e.stopPropagation();
      stepRef.current(e.key === 'ArrowDown' ? 1 : -1);
    };
    el.addEventListener('keydown', onKey);
    return () => el.removeEventListener('keydown', onKey);
  }, []);
  const webSlider = web
    ? ({ tabIndex: 0, dataSet: { drum: '' }, 'aria-valuemin': 0, 'aria-valuemax': labels.length - 1, 'aria-valuenow': index, 'aria-valuetext': valueText } as object)
    : null;

  return (
    <View
      ref={box}
      {...webSlider}
      style={{ flex }}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: valueText }}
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
        snapToInterval={DRUM_ROW}
        decelerationRate="fast"
        onScroll={follow}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(e) => pick(e.nativeEvent.contentOffset.y)}
        onScrollEndDrag={(e) => {
          if (!e.nativeEvent.velocity || Math.abs(e.nativeEvent.velocity.y) < 0.05) pick(e.nativeEvent.contentOffset.y);
        }}
        contentContainerStyle={styles.pad}
      >
        {labels.map((text, i) => {
          // Where this row sits on the drum follows the scroll: d rows below the middle.
          const r = SPOTS.map((d) => (i - d) * DRUM_ROW);
          const drumY = y.interpolate({ inputRange: r, outputRange: DRUM_Y, extrapolate: 'clamp' });
          const tilt = y.interpolate({ inputRange: r, outputRange: DRUM_TILT, extrapolate: 'clamp' });
          const fade = y.interpolate({ inputRange: r, outputRange: DRUM_FADE, extrapolate: 'clamp' });
          return (
            // Tap the chosen row to set it; tap another to turn to it.
            <Pressable key={`${i}-${text}`} focusable={false} tabIndex={-1} aria-hidden={web || undefined} onPress={() => (i === at ? onSet() : go(i))} style={web ? ({ scrollSnapAlign: 'center' } as object) : null}>
              <Animated.View
                style={[styles.row, { opacity: fade, transform: [{ perspective: 1200 }, { translateY: drumY }, { rotateX: tilt }] }]}
              >
                <Text style={[styles.num, unit ? styles.numWithUnit : null]}>{text}</Text>
                {unit ? <Text style={[styles.unit, i !== at && styles.unitOff]}>{unit}</Text> : null}
              </Animated.View>
            </Pressable>
          );
        })}
      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  band: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: (DRUM_H - DRUM_ROW) / 2,
    height: DRUM_ROW,
    borderRadius: 16,
    borderCurve: 'continuous',
    backgroundColor: color.slab,
  },
  scroller: { height: DRUM_H },
  pad: { paddingVertical: (DRUM_H - DRUM_ROW) / 2 },
  row: { height: DRUM_ROW, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  num: { ...type.numberS, color: color.ink, fontVariant: ['tabular-nums'], textAlign: 'center' },
  numWithUnit: { minWidth: 30, textAlign: 'right' },
  // A unit sits back from its number, as "/hr" in the rate field: regular and grey. It was
  // semibold, heavier than the digits beside it (Edward, 7 Dec).
  unit: { ...type.body, color: color.sub, minWidth: 34 },
  unitOff: { color: color.photoClear },
});
