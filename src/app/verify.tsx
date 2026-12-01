import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { OnboardingBar, Screen } from '../components/Chrome';
import { Tappable } from '../components/Tappable';
import { Button, Fake, Gap, noFocusRing, press, T } from '../components/ui';
import { cleanCode, codeAccepted, CODE_LENGTH, maskPhone } from '../logic/account';
import { done } from '../logic/haptics';
import { setupStep } from '../logic/state';
import { useStore } from '../state/AppStore';
import { color, type } from '../theme/tokens';

/**
 * The texted code: six boxes over one real field, so iPhone's "From Messages" fill, paste and
 * VoiceOver all see a single input. It signs in the moment the sixth digit lands.
 */
export default function Verify() {
  const { s, a } = useStore();
  // Signing back in: the number screen keeps its "Welcome back" title when you go back to it.
  const back = useLocalSearchParams<{ mode?: string }>().mode === 'back';
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [focused, setFocused] = useState(true);
  const ready = codeAccepted(code);

  const finish = (c: string) => {
    if (!codeAccepted(c)) return;
    done();
    a.verify();
  };
  // Move on once the sign-in is saved (before that, setup would send us back here). A driver
  // signing back in has finished setup: straight to Today. Otherwise the next setup step.
  useEffect(() => {
    if (!s.signedIn) return;
    const next = setupStep(s);
    // Signed back in with setup done: Today, with welcome and sign-in cleared out from under it.
    if (!next && router.canDismiss()) router.dismissAll();
    router.replace(next ?? '/today');
  }, [s]);
  const change = (v: string) => {
    const c = cleanCode(v);
    setCode(c);
    if (c.length === CODE_LENGTH) finish(c);
  };

  return (
    <Screen
      header={<OnboardingBar onBack={() => router.dismissTo({ pathname: '/sign-in', params: back ? { mode: 'back' } : {} })} />}
      footer={<Button label="Continue" disabled={!ready} onPress={() => finish(code)} />}
    >
      <T v="h2">Enter the code</T>
      <Gap h={8} />
      <T v="body" c={color.sub}>
        {`Sent by text to ${s.phone ? maskPhone(s.phone) : 'your phone'}.`}
        <Fake label="Faked: any 6 digits" />
      </T>
      <Gap h={24} />
      <Pressable accessible={false} style={styles.boxes}>
        {Array.from({ length: CODE_LENGTH }, (_, i) => {
          const on = focused && (i === code.length || (i === CODE_LENGTH - 1 && code.length === CODE_LENGTH));
          return (
            <View key={i} style={[styles.box, on && styles.boxOn]}>
              <T v="h2" c={color.ink} style={styles.digit}>{code[i] ?? ''}</T>
            </View>
          );
        })}
        <TextInput
          value={code}
          onChangeText={change}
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
      <View style={styles.links}>
        <Tappable highlight="fade" accessibilityRole="button" onPress={() => setSent(true)} hitSlop={10} give={1} style={press.hit}>
          <T v="bodySmall" c={color.ink} style={styles.link}>{sent ? 'Sent again' : 'Text me a new code'}</T>
        </Tappable>
        <Tappable highlight="fade" accessibilityRole="button" onPress={() => router.dismissTo({ pathname: '/sign-in', params: back ? { mode: 'back' } : {} })} hitSlop={10} give={1} style={press.hit}>
          <T v="bodySmall" c={color.ink} style={styles.link}>Change number</T>
        </Tappable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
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
  links: { flexDirection: 'row', justifyContent: 'space-between' },
  link: { textDecorationLine: 'underline' },
});
