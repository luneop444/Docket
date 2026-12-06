import { router, useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { Screen, TopBar } from '../components/Chrome';
import { EdgeLight } from '../components/EdgeLight';
import { CheckIcon, ClockIcon, DollarIcon } from '../components/Icons';
import { SYSTEM_SPRING_RN } from '../components/spring';
import { useReduceMotion } from '../components/stepMotion';
import { Button, Gap, T } from '../components/ui';
import { color, fontFamily, paidGlow } from '../theme/tokens';

/**
 * v1 01 Welcome. Edward's reference (4 Dec, a wallet app's first screen): a track of words that
 * rolls up through the middle, the current one bright with its icon, the ones above and below
 * faint; the screen lit from the bottom. Here the light is the app's own lime (the Today card's
 * light over the whole screen, without its rim, which read as a border round the phone), and the words are what Docket does with a stop, in order:
 * track the time, check it against your company's rules, claim what's owed.
 * The headline and the two buttons are as they were, at the bottom, under the light.
 */
const STEPS = [
  { word: 'Track', Icon: ClockIcon },
  { word: 'Check', Icon: CheckIcon },
  { word: 'Claim', Icon: DollarIcon },
];
const SIZE = 48; // the words, a step up from the headline (34), as in the reference
const ROW = 76;
const ICON = 30;
const ICON_GAP = 12;
const HOLD = 2200; // ms on each word
const native = Platform.OS !== 'web';
/** How strong the wrapping edge light is from top to bottom: a trace at the top, full at the bottom. */
const WRAP = 'linear-gradient(to bottom, rgba(0,0,0,0.5) 0%, rgba(0,0,0,0.3) 30%, rgba(0,0,0,0.55) 65%, black 100%)';

/**
 * The words in a column, three copies long so it can roll forever: `pos` counts rows, and once
 * it's into the third copy it jumps back one copy, to the same words in the same place.
 */
function Track() {
  const reduce = useReduceMotion();
  // Only rolls while Welcome is showing: it stays mounted under every onboarding page.
  const focused = useIsFocused();
  const n = STEPS.length;
  const rows = [...STEPS, ...STEPS, ...STEPS];
  const [pos] = useState(() => new Animated.Value(n));
  const at = useRef(n);
  useEffect(() => {
    if (reduce || !focused) return;
    const id = setInterval(() => {
      if (at.current >= 2 * n) {
        at.current -= n;
        pos.setValue(at.current);
      }
      at.current += 1;
      Animated.spring(pos, { toValue: at.current, ...SYSTEM_SPRING_RN, useNativeDriver: native }).start();
    }, HOLD);
    return () => clearInterval(id);
  }, [reduce, focused, n, pos]);
  return (
    <View
      accessible
      accessibilityLabel="Track your time, check it, claim what you're owed"
      style={styles.window}
    >
      <Animated.View style={{ transform: [{ translateY: Animated.multiply(Animated.subtract(pos, 1), -ROW) }] }}>
        {rows.map(({ word, Icon }, k) => {
          // How far this row is from the middle one, in rows.
          const d = Animated.subtract(pos, k);
          const lit = d.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0], extrapolate: 'clamp' });
          return (
            <View key={k} style={styles.row} importantForAccessibility="no-hide-descendants">
              <Animated.View style={[styles.icon, { opacity: lit, transform: [{ scale: lit.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>
                <Icon c={color.signal} size={ICON} />
              </Animated.View>
              <Animated.Text
                style={[
                  styles.word,
                  {
                    opacity: d.interpolate({ inputRange: [-2, -1, 0, 1, 2], outputRange: [0, 0.16, 1, 0.16, 0], extrapolate: 'clamp' }),
                    transform: [{ translateX: lit.interpolate({ inputRange: [0, 1], outputRange: [0, ICON + ICON_GAP] }) }],
                  },
                ]}
              >
                {word}
              </Animated.Text>
            </View>
          );
        })}
      </Animated.View>
    </View>
  );
}

/**
 * The light is a full-screen blended layer, costly to composite: kept under every onboarding page,
 * it made their slides stutter (Edward, 5 Dec; measured: worst frame 200ms with it, 70ms without).
 * So it goes once Welcome is covered, after the page over it has finished sliding in, and comes
 * back the moment Welcome is coming back.
 */
function useShown() {
  const focused = useIsFocused();
  // Gone only once covered for 700ms; back the moment Welcome is showing again (no state change
  // needed for that: `focused` alone brings it back).
  const [covered, setCovered] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setCovered(!focused), focused ? 0 : 700);
    return () => clearTimeout(t);
  }, [focused]);
  return focused || !covered;
}

export default function Welcome() {
  const lit = useShown();
  return (
    <View style={styles.flex}>
      <Screen
        header={<TopBar />}
        contentStyle={styles.grow}
        footer={
          <>
            <T v="h1">{'Your detention,\ntimed and checked.'}</T>
            <Gap h={28} />
            <Button label="Create account" onPress={() => router.push('/sign-in')} />
            <Button label="I already have an account" variant="text" labelColor={color.ink} onPress={() => router.push({ pathname: '/sign-in', params: { mode: 'back' } })} />
          </>
        }
      >
        {/* The header scrolls with the content, so the track centres in what's left under it. */}
        <View style={styles.middle}>
          <Track />
        </View>
      </Screen>
      {/* The Today card's lime light, over the whole screen, from the bottom up. Screen blending
          adds light, so the white button stays white and the text stays readable. */}
      {lit ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.light]}>
          <EdgeLight at={0.5} rim={false} />
          {/* The edge light wraps the whole screen (Edward, 5 Dec): up both sides and along the top,
              fading as it climbs, so the bottom stays the brightest and the top is a trace of it.
              Only the edge: the fill stays at the bottom, under the headline. */}
          {Platform.OS === 'web' && paidGlow ? (
            <View
              style={[
                StyleSheet.absoluteFill,
                { boxShadow: paidGlow.edge, maskImage: WRAP, WebkitMaskImage: WRAP } as object,
              ]}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grow: { flexGrow: 1 },
  middle: { flex: 1, justifyContent: 'center' },
  light: { mixBlendMode: 'screen' } as object,
  // Three rows show: the one before, the current one, the one after.
  window: { height: ROW * 3, overflow: 'hidden' },
  row: { height: ROW, flexDirection: 'row', alignItems: 'center' },
  icon: { position: 'absolute', left: 0, width: ICON, alignItems: 'center' },
  word: { fontFamily: fontFamily.medium, fontSize: SIZE, letterSpacing: -2, color: color.ink },
});
