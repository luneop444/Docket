import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { OnboardingBar, Screen } from '../components/Chrome';
import { CheckIcon } from '../components/Icons';
import { useReduceMotion } from '../components/stepMotion';
import { Button, Gap, noFocusRing, T } from '../components/ui';
import { cleanCode, codeAccepted, CODE_LENGTH, formatPhone } from '../logic/account';
import { done, tick } from '../logic/haptics';
import { setupStep } from '../logic/state';
import { useStore } from '../state/AppStore';
import { EdgeLight } from '../components/EdgeLight';
import { color, paidGlow, type } from '../theme/tokens';

/**
 * The texted code: six boxes over one real field, so iPhone's "From Messages" fill, paste and
 * VoiceOver all see a single input. It signs in the moment the sixth digit lands.
 */
/** Seconds before a new code can be asked for. */
const RESEND_WAIT = 30;

export default function Verify() {
  const { s, a } = useStore();
  // Signing back in: the number screen keeps its "Welcome back" title when you go back to it.
  const params = useLocalSearchParams<{ mode?: string; phone?: string }>();
  const back = params.mode === 'back';
  // A new number from Account: the driver is already signed in, so the code saves the number
  // and goes back to Account instead of moving on through setup.
  const changing = params.mode === 'change' && !!params.phone;
  const sentTo = changing ? params.phone! : s.phone;
  const [code, setCode] = useState('');
  const [wait, setWait] = useState(RESEND_WAIT);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  const [focused, setFocused] = useState(true);
  const ready = codeAccepted(code);
  const reduce = useReduceMotion();
  // Verified: the boxes light up in lime left to right and "Verified" shows, so the sign-in is seen
  // before the next screen replaces this one (it used to cut straight away, 1 Dec).
  const [ok, setOk] = useState(false);
  const [verified] = useState(() => new Animated.Value(0));
  const holdTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(holdTimer.current), []);

  const finish = (c: string) => {
    if (!codeAccepted(c) || ok) return;
    setOk(true);
    done();
    Animated.timing(verified, { toValue: 1, duration: reduce ? 0 : 220, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    // The six boxes take 220ms plus 5 × 45ms of stagger; hold a beat on the finished state.
    holdTimer.current = setTimeout(
      () => {
        if (!changing) return a.verify();
        a.changePhone(params.phone!);
        router.dismissTo('/account-settings');
      },
      reduce ? 300 : 750,
    );
  };
  // Move on once the sign-in is saved (before that, setup would send us back here). A driver
  // signing back in has finished setup: straight to Today. Otherwise the next setup step.
  // Once: the store changes again right after (each write re-runs this), and a second replace
  // mid-slide snapped the push to its end, so code to name read as a cut (Edward, 8 Dec).
  const moved = useRef(false);
  useEffect(() => {
    if (changing || !s.signedIn || moved.current) return;
    moved.current = true;
    const next = setupStep(s);
    // Signed back in with setup done: Today, with welcome and sign-in cleared out from under it.
    if (!next && router.canDismiss()) router.dismissAll();
    router.replace(next ?? '/today');
  }, [s, changing]);
  const change = (v: string) => {
    const c = cleanCode(v);
    setCode(c);
    if (c.length === CODE_LENGTH) finish(c);
  };

  return (
    <Screen
      header={<OnboardingBar onBack={() => (changing ? router.back() : router.dismissTo({ pathname: '/sign-in', params: back ? { mode: 'back' } : {} }))} />}
      footer={<Button label="Continue" disabled={!ready || ok} onPress={() => finish(code)} />}
    >
      <T v="h2">Enter the code</T>
      <Gap h={8} />
      <T v="body" c={color.sub}>
        {/* The whole number, not •••-•••-1667: it was typed a moment ago, so hiding it guarded
            nothing, and shown it can be checked for a typo beside "Change number" (Edward, 4 Dec). */}
        {sentTo ? `Sent to ${formatPhone(sentTo)}.` : 'Sent to your phone.'}
      </T>
      <Gap h={24} />
      <Pressable accessible={false} style={styles.boxes}>
        {Array.from({ length: CODE_LENGTH }, (_, i) => {
          const on = !ok && focused && (i === code.length || (i === CODE_LENGTH - 1 && code.length === CODE_LENGTH));
          return <CodeBox key={i} digit={code[i] ?? ''} on={on} ok={ok} index={i} reduce={reduce} />;
        })}
        <TextInput
          value={code}
          onChangeText={change}
          editable={!ok}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="sms-otp"
          maxLength={CODE_LENGTH}
          autoFocus
          caretHidden
          accessibilityLabel={`Code, ${CODE_LENGTH} digits`}
          style={styles.hidden}
        />
      </Pressable>
      <Gap h={20} />
      {ok ? (
        <Animated.View style={[styles.verified, { opacity: verified, transform: [{ translateY: verified.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }]}>
          <View style={styles.tick}>
            <CheckIcon c={color.onSignal} size={12} />
          </View>
          <T v="bodyStrong">Verified</T>
        </Animated.View>
      ) : (
      // A new code after a short wait, as Uber, WhatsApp and Apple do: no run of texts from
      // repeat taps (they cost, and carriers throttle them), and it says a code takes a moment.
      // The app's text button, not an underlined web link. No "Change number": it did what the
      // back arrow does, and the whole number is shown above to check (Edward, 4 Dec).
      <Button
        variant="text"
        label={wait > 0 ? `Text me a new code in 0:${String(wait).padStart(2, '0')}` : 'Text me a new code'}
        disabled={wait > 0}
        // Grey while it waits, white once it can be tapped (the text button alone looked the same both ways).
        labelColor={wait > 0 ? color.sub : color.ink}
        onPress={() => {
          tick();
          setWait(RESEND_WAIT);
        }}
      />
      )}
    </Screen>
  );
}

/**
 * One box. A digit pops in as it lands (from 0.85, 120ms); once the code is verified the box
 * lights up with the lime glow, its digit staying white, 45ms after the box before it. Reduce Motion: no pop,
 * no wave.
 */

function CodeBox({ digit, on, ok, index, reduce }: { digit: string; on: boolean; ok: boolean; index: number; reduce: boolean }) {
  // Verified: the card the glow sits on, clipped to the box (Edward, 5 Dec: solid lime boxes
  // were from before the glow system).
  const lightCard = ok ? [paidGlow?.card ?? null, styles.clip] : null;
  const [pop] = useState(() => new Animated.Value(1));
  const [lit] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!digit || reduce) return;
    pop.setValue(0.85);
    // JS-driven like the lime fade below: both animate the same digit, and iOS throws (a crash
    // in a release build) when one element mixes native- and JS-driven animations (build 8).
    Animated.timing(pop, { toValue: 1, duration: 120, easing: Easing.out(Easing.back(2)), useNativeDriver: false }).start();
  }, [digit, reduce, pop]);
  useEffect(() => {
    if (!ok) return;
    Animated.timing(lit, { toValue: 1, duration: reduce ? 0 : 220, delay: reduce ? 0 : index * 45, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [ok, reduce, index, lit]);
  return (
    <Animated.View style={[styles.box, on && styles.boxOn, lightCard]}>
      {/* The system's lime light, lit box by box. */}
      {ok ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: lit }]}>
          <EdgeLight at={0.3} to={1} small />
        </Animated.View>
      ) : null}
      <Animated.Text
        style={[
          type.h2,
          styles.digit,
          { color: color.ink, transform: [{ scale: pop }] },
        ]}
      >
        {digit}
      </Animated.Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tick: { width: 22, height: 22, borderRadius: 11, backgroundColor: color.signal, alignItems: 'center', justifyContent: 'center' },
  boxes: { flexDirection: 'row', gap: 8 },
  box: {
    flex: 1,
    height: 60,
    borderRadius: 16,
    borderCurve: 'continuous',
    backgroundColor: color.slab,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { boxShadow: `inset 0 0 0 2px ${color.ink}` },
  digit: { fontVariant: ['tabular-nums'] },
  // The real field covers the boxes, invisible: taps, paste and autofill land in it.
  hidden: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, ...type.body, color: color.photoClear, opacity: 0.02, ...noFocusRing },
});
