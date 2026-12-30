import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { useReduceMotion } from './stepMotion';

const native = Platform.OS !== 'web';

/**
 * Light round the whole screen that moves: Edward's reference (29 Dec, a "Just a moment" loading
 * screen), measured off the recording. An even rim on all four edges, half strength at about 5%
 * of the screen's width; and a swell on each side, the two mirroring each other, where the rim is
 * about 9% deep and turns from its colour to its hottest (orange to yellow there, lime to pale
 * lime here). They swing slowly down and up the sides, easing at each end, and never leave the
 * screen: they don't go round the corners or along the top and bottom.
 * The rim is a plain inset shadow and the swells are drawn once and only moved, so nothing is
 * redrawn as it runs. With Reduce Motion the swells rest where they are.
 */
/**
 * The swing, fitted to the recording (22 readings over 3 seconds, within 0.1% of the screen's
 * height; a steady pace is 17 times further off): a sine between these two heights, 11.1 seconds
 * there and back. The recording shows the way down and the slowing at the bottom; the top turn is
 * where the same sine puts it.
 */
const TOP = 0.24;
const BOTTOM = 0.85;
const WAY = 5550; // ms from one end to the other
/** Where they rest with Reduce Motion. */
const REST = 0.4;
/** How a swell fades from its middle to its outline (a bell curve). */
const BELL: [number, number][] = [[0, 1], [0.2, 0.9], [0.4, 0.63], [0.6, 0.32], [0.8, 0.09], [1, 0]];

export function EdgeGlow({ rgb, hot, corner = 0 }: { rgb: string; hot: string; corner?: number }) {
  const reduce = useReduceMotion();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const { w, h } = size;
  const [y] = useState(() => new Animated.Value(TOP));
  useEffect(() => {
    if (reduce) {
      y.setValue(REST);
      return;
    }
    y.setValue(TOP);
    const go = (toValue: number) =>
      Animated.timing(y, { toValue, duration: WAY, easing: Easing.inOut(Easing.sin), useNativeDriver: native, isInteraction: false });
    const swing = Animated.loop(Animated.sequence([go(BOTTOM), go(TOP)]));
    swing.start();
    return () => swing.stop();
  }, [reduce, y]);

  // The rim's half-strength depth, a step under the reference's: its text sat well clear of the
  // edge, ours starts 20px in. Capped, so a tablet's rim stays a rim.
  const u = Math.min(w * 0.044, 28);
  const rim = `inset 0 0 ${(u * 1.3).toFixed(1)}px ${(u * 0.45).toFixed(1)}px rgba(${rgb},0.92), inset 0 0 ${(u * 3.4).toFixed(1)}px ${(u * 0.4).toFixed(1)}px rgba(${rgb},0.3)`;
  const swell = { rx: u * 2.05, ry: h * 0.3 };
  const core = { rx: u * 1.15, ry: h * 0.17 };
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.clip, { borderRadius: corner }]}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {h ? (
        <>
          <View style={[StyleSheet.absoluteFill, { borderRadius: corner, boxShadow: rim } as object]} />
          <Animated.View
            style={[
              styles.swells,
              { height: swell.ry * 2, top: -swell.ry, transform: [{ translateY: Animated.multiply(y, h) }] },
              native ? null : ({ willChange: 'transform' } as object),
            ]}
          >
            <Svg width={w} height={swell.ry * 2}>
              <Defs>
                <RadialGradient id="edge-swell" cx="50%" cy="50%" rx="50%" ry="50%">
                  {BELL.map(([at, o]) => <Stop key={at} offset={at} stopColor={`rgb(${rgb})`} stopOpacity={o * 0.95} />)}
                </RadialGradient>
                <RadialGradient id="edge-core" cx="50%" cy="50%" rx="50%" ry="50%">
                  {BELL.map(([at, o]) => <Stop key={at} offset={at} stopColor={`rgb(${hot})`} stopOpacity={o} />)}
                </RadialGradient>
              </Defs>
              {[0, w].map((x) => <Ellipse key={`s${x}`} cx={x} cy={swell.ry} rx={swell.rx} ry={swell.ry} fill="url(#edge-swell)" />)}
              {[0, w].map((x) => <Ellipse key={`c${x}`} cx={x} cy={swell.ry} rx={core.rx} ry={core.ry} fill="url(#edge-core)" />)}
            </Svg>
          </Animated.View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  swells: { position: 'absolute', left: 0, right: 0 },
});
