import { useEffect, useId, useMemo, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, TextInput, View } from 'react-native';
import Svg, { ClipPath, Defs, Path } from 'react-native-svg';
import { SQUIRCLE_RATIO, squircleExtent } from '../logic/squircle';
import { color, radius, type } from '../theme/tokens';
import { useReduceMotion } from './stepMotion';
import { noFocusRing } from './ui';

/**
 * A labelled text field (the driver's name, load number, stop names), after Bencho's Label
 * input (bencho.dev/blocks/label-input). The label is the placeholder until you're in the
 * field. On focus it lifts into the top edge, a small hop runs along its letters, the outline
 * darkens in place, and the top line parts under the label from its middle outward.
 * One thing moves: the outline never redraws, it only changes ink and opens the gap.
 *
 * Timings are Bencho's: lift and gap 420ms cubic-bezier(.22,1,.36,1); ink 220ms; hop 460ms,
 * up 3pt at 38%, cubic-bezier(.3,.7,.3,1), 24ms later per letter, only on focus.
 * Docket's own: 48pt tall, its squircle corner, its 3:1 track outline at rest, and its 2pt
 * ink focus ring, so it matches every other field. Under Reduce Motion it moves in 160ms and doesn't hop.
 *
 * The example hint ("e.g. 48262") shows only while the field is focused and empty, once the
 * label has cleared the spot.
 */

const H = 48;
/** The lifted label's size against its resting one. */
const S = 0.78;
const LIFT_MS = 420;
const INK_MS = 220;
const HOP_MS = 460;
const HOP_STEP_MS = 24;
const HOP_PEAK = 0.38;
const CALM_MS = 160;
/** The hint waits for the label to clear its spot before fading in. */
const HINT_DELAY_MS = 120;
const lift = Easing.bezier(0.22, 1, 0.36, 1);
const hopEase = Easing.bezier(0.3, 0.7, 0.3, 1);
const native = Platform.OS !== 'web';
const LINE = 20;

/** Length of one squircle corner with extent 1 (it scales with the extent), measured once. */
const UNIT_CORNER = (() => {
  const k = SQUIRCLE_RATIO;
  const at = (t: number) => {
    const u = 1 - t;
    return [3 * u * t * t * k + t * t * t, u * u * u + 3 * u * u * t * k];
  };
  let len = 0;
  let [px, py] = at(0);
  for (let i = 1; i <= 400; i++) {
    const [x, y] = at(i / 400);
    len += Math.hypot(x - px, y - py);
    [px, py] = [x, y];
  }
  return len;
})();

/**
 * The field's squircle (the app's corner, see Squircles.web), drawn here instead of by the box's
 * clip so the lifted label isn't cut off. One closed path starting at the middle of the notch,
 * so the outline has no seams and the gap can open from its middle with a dash.
 */
function shape(W: number, e: number, nm: number) {
  const k = e * SQUIRCLE_RATIO;
  const d = [
    `M ${nm} 0`,
    `L ${W - e} 0`,
    `C ${W - k} 0 ${W} ${k} ${W} ${e}`,
    `L ${W} ${H - e}`,
    `C ${W} ${H - k} ${W - k} ${H} ${W - e} ${H}`,
    `L ${e} ${H}`,
    `C ${k} ${H} 0 ${H - k} 0 ${H - e}`,
    `L 0 ${e}`,
    `C 0 ${k} ${k} 0 ${e} 0`,
    'Z',
  ].join(' ');
  return { d, length: 2 * (W - 2 * e) + 2 * (H - 2 * e) + 4 * e * UNIT_CORNER };
}

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  onBg,
  autoFocus,
  onSubmit,
  name,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  /** An example, shown while the field is focused and empty. */
  placeholder?: string;
  /** On a grey card, so the field is white. */
  onBg?: boolean;
  autoFocus?: boolean;
  onSubmit?: () => void;
  /** A person's name: autofill offers it and it isn't autocorrected. */
  name?: boolean;
}) {
  const reduce = useReduceMotion();
  const clipId = `field-${useId().replace(/[^a-zA-Z0-9-]/g, '')}`;
  const [focused, setFocused] = useState(false);
  const filled = value.length > 0;
  const up = focused || filled;

  const [W, setW] = useState(0);
  const e = squircleExtent(radius.chip, W || 100, H);
  /**
   * The notch opens where the corner has flattened into the top edge (0.06pt off it, like
   * Bencho's 1pt into a round corner), so a rounder field starts its label further in.
   */
  const x0 = Math.round(e * 0.84);
  const lx = x0 + 5;
  /** The notch is the label's own width, so it's measured. */
  const [lw, setLw] = useState(40);
  const x1 = lx + lw * S + 5;
  const nm = (x0 + x1) / 2;
  const half = (x1 - x0) / 2;
  const sq = W ? shape(W, e, nm) : null;

  const letters = [...label];
  const [liftV] = useState(() => new Animated.Value(up ? 1 : 0));
  const [gapV] = useState(() => new Animated.Value(up ? 1 : 0));
  const [inkV] = useState(() => new Animated.Value(0));
  const [hintV] = useState(() => new Animated.Value(0));
  /** One hop per letter, made again only if the label changes. */
  const hops = useMemo(() => [...label].map(() => new Animated.Value(0)), [label]);
  /** How open the gap is, 0 to 1, followed each frame so the dash can be redrawn. */
  const [open, setOpen] = useState(up ? 1 : 0);
  useEffect(() => {
    const id = gapV.addListener(({ value: v }) => setOpen(v));
    return () => gapV.removeListener(id);
  }, [gapV]);

  useEffect(() => {
    const d = reduce ? CALM_MS : LIFT_MS;
    const to = up ? 1 : 0;
    Animated.parallel([
      Animated.timing(liftV, { toValue: to, duration: d, easing: lift, useNativeDriver: native }),
      Animated.timing(gapV, { toValue: to, duration: d, easing: lift, useNativeDriver: false }),
    ]).start();
  }, [up, reduce, liftV, gapV]);

  useEffect(() => {
    const d = reduce ? CALM_MS : INK_MS;
    Animated.timing(inkV, { toValue: focused ? 1 : 0, duration: d, useNativeDriver: false }).start();
    Animated.timing(hintV, {
      toValue: focused ? 1 : 0,
      duration: d,
      delay: focused && !reduce ? HINT_DELAY_MS : 0,
      useNativeDriver: false,
    }).start();
    if (!focused || reduce) return;
    const runs = hops.map((h, i) => {
      h.setValue(0);
      return Animated.sequence([
        Animated.delay(i * HOP_STEP_MS),
        Animated.timing(h, { toValue: 1, duration: HOP_MS * HOP_PEAK, easing: hopEase, useNativeDriver: false }),
        Animated.timing(h, { toValue: 0, duration: HOP_MS * (1 - HOP_PEAK), easing: hopEase, useNativeDriver: false }),
      ]);
    });
    const all = Animated.parallel(runs);
    all.start();
    return () => all.stop();
  }, [focused, reduce, inkV, hintV, hops]);

  const ink = inkV.interpolate({ inputRange: [0, 1], outputRange: [color.sub, color.ink] });
  // The path starts mid-notch: hide g on each side of its start, show the rest.
  const g = open * half;
  const dash = sq && g > 0.01 ? [0, g, sq.length - 2 * g, g] : undefined;

  return (
    <View style={styles.wrap}>
      <View style={styles.box} onLayout={(ev) => setW(ev.nativeEvent.layout.width)}>
        {sq ? (
          <>
            {/* Like the app's other rings: a stroke on the shape at twice the width, its outer half clipped off. */}
            <Svg width={W} height={H} style={StyleSheet.absoluteFill} pointerEvents="none">
              <Defs>
                <ClipPath id={clipId}>
                  <Path d={sq.d} />
                </ClipPath>
              </Defs>
              <Path d={sq.d} fill={onBg ? color.bg : color.glass} />
              <Path d={sq.d} fill="none" stroke={color.track} strokeWidth={2} strokeDasharray={dash} clipPath={`url(#${clipId})`} />
            </Svg>
            <Animated.View style={[StyleSheet.absoluteFill, { opacity: inkV }]} pointerEvents="none">
              <Svg width={W} height={H}>
                <Defs>
                  <ClipPath id={`${clipId}-f`}>
                    <Path d={sq.d} />
                  </ClipPath>
                </Defs>
                <Path d={sq.d} fill="none" stroke={color.ink} strokeWidth={4} strokeDasharray={dash} clipPath={`url(#${clipId}-f)`} />
              </Svg>
            </Animated.View>
          </>
        ) : null}

        <TextInput
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoCorrect={false}
          autoFocus={autoFocus}
          onSubmitEditing={onSubmit}
          returnKeyType={onSubmit ? 'next' : undefined}
          {...(name ? { autoComplete: 'given-name' as const, textContentType: 'givenName' as const, autoCapitalize: 'words' as const } : {})}
          accessibilityLabel={label}
          accessibilityHint={placeholder}
          style={[styles.input, { paddingLeft: lx, paddingRight: lx }]}
        />

        {placeholder && !filled ? (
          <Animated.Text style={[styles.hint, { left: lx, right: lx, opacity: hintV }]} numberOfLines={1} pointerEvents="none" aria-hidden>
            {placeholder}
          </Animated.Text>
        ) : null}

        <Animated.View
          pointerEvents="none"
          aria-hidden
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={[
            styles.label,
            {
              left: lx,
              transform: [
                { translateY: liftV.interpolate({ inputRange: [0, 1], outputRange: [0, -H / 2] }) },
                { scale: liftV.interpolate({ inputRange: [0, 1], outputRange: [1, S] }) },
              ],
            },
          ]}
        >
          <View style={styles.letters} onLayout={(ev) => setLw(ev.nativeEvent.layout.width)}>
            {letters.map((ch, i) => (
              <Animated.Text
                key={i}
                style={[
                  styles.letter,
                  { color: ink, transform: [{ translateY: hops[i].interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }] },
                ]}
              >
                {ch}
              </Animated.Text>
            ))}
          </View>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Room above the box for the lifted label (half its scaled line).
  wrap: { paddingTop: Math.ceil((LINE * S) / 2) },
  box: { height: H, position: 'relative' },
  input: {
    ...type.body,
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: H,
    color: color.ink,
    backgroundColor: 'transparent',
    ...noFocusRing,
  },
  hint: { ...type.body, position: 'absolute', top: (H - LINE) / 2, lineHeight: LINE, color: color.sub },
  label: { position: 'absolute', top: (H - LINE) / 2, height: LINE, transformOrigin: 'left center' },
  letters: { flexDirection: 'row' },
  letter: { ...type.body, lineHeight: LINE, letterSpacing: -0.16 },
});
