import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { OnboardingBar, Screen } from '../components/Chrome';
import { hideDone, showDone } from '../components/KeyboardDone';
import { Button, Gap, noFocusRing, T } from '../components/ui';
import { formatPhone, isPhone, phoneDigits } from '../logic/account';
import { useStore } from '../state/AppStore';
import { color, type } from '../theme/tokens';

/**
 * Sign in or create an account with a phone number: one field, then a texted code. The same
 * screen for both; only the title changes. A US number, formatted as it's typed.
 */
export default function SignIn() {
  const { s, a } = useStore();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const back = mode === 'back';
  // From Account: a new number for a signed-in driver. Nothing is saved until its code is in.
  const changing = mode === 'change';
  const [phone, setPhone] = useState(s.phone && !changing ? formatPhone(s.phone) : '');
  const [focused, setFocused] = useState(false);
  // The phone pad has no return key on iPhone: Done over the keyboard puts it away.
  const [done] = useState(() => ({}));
  const ready = isPhone(phone);
  const asked = useRef(false);
  const next = () => {
    if (!ready) return;
    if (changing) {
      router.push({ pathname: '/verify', params: { mode: 'change', phone: phoneDigits(phone) } });
      return;
    }
    asked.current = true;
    a.setPhone(phoneDigits(phone));
  };
  // Go to the code once the number is saved (before that, setup would send us back here).
  useEffect(() => {
    if (asked.current && s.phone === phoneDigits(phone)) {
      asked.current = false;
      router.push({ pathname: '/verify', params: back ? { mode: 'back' } : {} });
    }
  }, [s, phone, back]);
  return (
    <Screen
      header={<OnboardingBar onBack={() => (changing ? router.back() : router.dismissTo('/welcome'))} />}
      footer={<Button label="Text me a code" disabled={!ready} onPress={next} />}
    >
      <T v="h2">{changing ? 'Your new number' : back ? 'Welcome back' : 'Your phone number'}</T>
      {/* No line under the title when signing up (Edward, 4 Dec): why an app wants your number
          goes without saying, and the button says what happens next. Signing back in, the line
          says which number. */}
      {back ? (
        <>
          <Gap h={8} />
          <T v="body" c={color.sub}>
            Sign in with the number you used before.
          </T>
        </>
      ) : null}
      <Gap h={24} />
      <View style={[styles.field, focused && styles.fieldFocus]}>
        <T v="body" c={color.sub}>+1</T>
        <TextInput
          value={phone}
          onChangeText={(v) => setPhone(formatPhone(v))}
          onFocus={() => {
            setFocused(true);
            showDone(done);
          }}
          onBlur={() => {
            setFocused(false);
            hideDone(done);
          }}
          placeholder="(412) 555-0134"
          placeholderTextColor={color.sub}
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel"
          autoFocus
          returnKeyType="next"
          onSubmitEditing={next}
          accessibilityLabel="Phone number"
          style={styles.input}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // A field you type into is a squircle, as Your rules' pay field (52 tall, 16 round): as a pill
  // it read as a button, right above the white pill that is one (Edward, 4 Dec). Only search,
  // iOS's capsule, is round.
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 52,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderCurve: 'continuous',
    backgroundColor: color.slab,
  },
  fieldFocus: { boxShadow: `inset 0 0 0 2px ${color.ink}` },
  input: { ...type.body, fontSize: 20, flex: 1, minWidth: 0, color: color.ink, fontVariant: ['tabular-nums'], ...noFocusRing },
});
