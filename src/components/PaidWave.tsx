import { useEffect, useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useReduceMotion } from './stepMotion';
import { paidGlow } from '../theme/tokens';

const native = Platform.OS !== 'web';

/** One pass over the card, then the light it leaves on the rim fades. */
const SWEEP = 900;
const REST = 1000;
/** The light ahead of the crest, and behind it. */
const FRONT = 46;
const TAIL = 104;
/** How much lower the crest is at the card's sides than at its highest point. */
const SAG = 20;

/**
 * A claim turning paid. A wave of the app's lime light rises through the card once and carries it
 * from what it was to what it is: above the wave the old card, below it the new one. Edward's
 * reference (31 Dec): "Sending" turning to "Sent" under a distortion wave.
 * Kept to the one moment Docket exists for, money confirmed as paid, so it stays worth something;
 * and to lime, which is money here, where the reference used every colour.
 * `k` names the state: a change of it plays the wave. `from`, given on the way in, is the card to
 * come from when the screen opens on the news itself. With Reduce Motion the new card is there.
 * Only moved and faded, never redrawn, so it runs on the iPhone's own animation thread.
 */
export function PaidWave({ k, children, from, wait = 0 }: { k: string; children: ReactElement; from?: ReactElement | null; wait?: number }) {
  const reduce = useReduceMotion();
  const [p] = useState(() => new Animated.Value(0));
  const [rim] = useState(() => new Animated.Value(0));
  const [old, setOld] = useState<ReactElement | null>(from ?? null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const last = useRef({ k, el: children });

  // The card as it was, kept until the change, then laid over the new one.
  useLayoutEffect(() => {
    if (last.current.k !== k && !reduce) {
      p.setValue(0);
      setOld(last.current.el);
    }
    last.current = { k, el: children };
  }, [k, children, reduce, p]);

  const ready = size.h > 0;
  useEffect(() => {
    if (!old || !ready) return;
    if (reduce) {
      const t = setTimeout(() => setOld(null), 0);
      return () => clearTimeout(t);
    }
    p.setValue(0);
    rim.setValue(0);
    const anim = Animated.sequence([
      Animated.delay(wait),
      Animated.parallel([
        Animated.timing(p, { toValue: 1, duration: SWEEP, easing: Easing.bezier(0.45, 0.05, 0.3, 1), useNativeDriver: native }),
        Animated.sequence([
          Animated.delay(SWEEP * 0.35),
          Animated.timing(rim, { toValue: 1, duration: SWEEP * 0.4, easing: Easing.out(Easing.quad), useNativeDriver: native }),
          Animated.timing(rim, { toValue: 0, duration: REST, easing: Easing.inOut(Easing.quad), useNativeDriver: native }),
        ]),
      ]),
    ]);
    anim.start(({ finished }) => {
      if (finished) setOld(null);
    });
    return () => anim.stop();
  }, [old, ready, reduce, wait, p, rim]);

  const { w, h } = size;
  const on = !!old && !reduce;
  // Where the crest is: from under the card, all its light clear of it, to over it.
  const crest = p.interpolate({ inputRange: [0, 1], outputRange: [h + FRONT, -(SAG + TAIL)] });
  // The old card ends in a straight line and the crest is a curve, so the line sits level with the
  // crest at the card's sides, and the light is solid from the crest down to it: never seen.
  const tall = h + FRONT + SAG + 8;
  const windowY = Animated.add(crest, SAG - tall);
  // The crest is part of one big circle, highest a little left of the middle.
  const cx = w * 0.46;
  const R = Math.max(1, (w - cx) ** 2 / (2 * SAG));
  return (
    <View onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {/* Not drawn until the wave sets off: a hair of it showed round the old card's corners. */}
      <Animated.View style={{ opacity: on ? p.interpolate({ inputRange: [0, 0.01], outputRange: [0, 1], extrapolate: 'clamp' }) : 1 }}>{children}</Animated.View>
      {on ? (
        <View pointerEvents="none" importantForAccessibility="no-hide-descendants" aria-hidden style={[StyleSheet.absoluteFill, styles.clip]}>
          {/* The old card, cut off at the join: a window slides up with it, and the card inside
              slides down as much, so it stays where it is. */}
          <Animated.View style={[styles.window, { height: tall, transform: [{ translateY: windowY }] }, LAYER]}>
            <Animated.View style={[{ transform: [{ translateY: Animated.multiply(windowY, -1) }] }, LAYER]}>{old}</Animated.View>
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, styles.clip, { boxShadow: RIM, opacity: rim } as object, native ? null : ({ willChange: 'opacity' } as object)]} />
          {w ? (
            <Animated.View style={[styles.wave, { transform: [{ translateY: Animated.subtract(crest, FRONT) }] }, LAYER]}>
              <Svg width={w} height={FRONT + SAG + TAIL}>
                <Defs>
                  <RadialGradient id="paid-wave" gradientUnits="userSpaceOnUse" cx={cx} cy={FRONT + R} r={R + FRONT}>
                    {STOPS.map(([at, c, o]) => <Stop key={at} offset={(R - at) / (R + FRONT)} stopColor={`rgb(${c})`} stopOpacity={o} />)}
                  </RadialGradient>
                </Defs>
                <Rect x={0} y={0} width={w} height={FRONT + SAG + TAIL} fill="url(#paid-wave)" />
              </Svg>
            </Animated.View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const LIME = paidGlow?.rgb ?? '212,245,76';
const PALE = '250,255,226';
/** Down through the wave, from the far end of its tail to the front: how far below the crest. */
const STOPS: [number, string, number][] = [
  [TAIL, LIME, 0],
  [TAIL * 0.72, LIME, 0.16],
  [TAIL * 0.45, LIME, 0.55],
  [SAG + 6, LIME, 1],
  [SAG * 0.55, '232,252,140', 1],
  [0, PALE, 1],
  [-6, '240,254,176', 0.9],
  [-FRONT * 0.45, LIME, 0.42],
  [-FRONT * 0.75, LIME, 0.12],
  [-FRONT, LIME, 0],
];
const RIM = `inset 0 0 26px 4px rgba(${LIME},0.95), inset 0 0 5px 1px rgba(${PALE},0.9)`;

/** Web: each moving part kept as a picture and slid, not drawn again every frame (Safari did). */
const LAYER = native ? null : ({ willChange: 'transform' } as object);

const styles = StyleSheet.create({
  clip: { overflow: 'hidden', borderRadius: 32, borderCurve: 'continuous' },
  window: { position: 'absolute', left: 0, right: 0, top: 0, overflow: 'hidden' },
  wave: { position: 'absolute', left: 0, right: 0, top: 0 },
});
