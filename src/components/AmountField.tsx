import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { formatAmount, showAmount, typeCents } from '../logic/settlement';
import { hideDone, showDone } from './KeyboardDone';
import { color, fontFamily, type } from '../theme/tokens';
import { noFocusRing } from './ui';

/**
 * A dollar amount field (Figma: Amount field), typed like a banking app: it always shows dollars
 * and cents, and each digit comes in from the right (2, 2, 6, 5 → 22.65), so there's no decimal
 * point to find. A key it can't take isn't silently dropped: the field rings red and says why
 * until the next good key. The number pad has no return key on iPhone, so a Done button floats
 * over the keyboard (KeyboardDone).
 */
export function AmountField({
  value,
  onChange,
  label,
  onSubmit,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  /** What the amount is, for VoiceOver. */
  label: string;
  onSubmit?: () => void;
  autoFocus?: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const shown = showAmount(value);
  const submit = () => {
    onChange(formatAmount(value));
    onSubmit?.();
  };
  // Done over the keyboard does what return would.
  const done = useRef<{ done?: () => void }>({});
  useEffect(() => {
    done.current.done = submit;
  });
  return (
    <View style={styles.wrap}>
      <View style={[styles.field, focused ? styles.fieldFocus : null, error ? styles.fieldError : null]}>
        <Text style={styles.dollar}>$</Text>
        <TextInput
          value={shown}
          onChangeText={(t) => {
            const r = typeCents(t);
            onChange(r.value);
            setError(r.error);
          }}
          onFocus={() => {
            setFocused(true);
            showDone(done.current);
          }}
          onBlur={() => {
            setFocused(false);
            hideDone(done.current);
            onChange(formatAmount(value));
          }}
          // The caret stays at the end, where the digits come in.
          selection={{ start: shown.length, end: shown.length }}
          placeholder="0.00"
          placeholderTextColor={color.sub}
          inputMode="numeric"
          keyboardType="number-pad"
          returnKeyType="done"
          autoFocus={autoFocus}
          style={styles.input}
          accessibilityLabel={label}
          accessibilityHint="Type the digits; the last two are the cents"
          onSubmitEditing={submit}
        />
      </View>
      {error ? (
        <Text style={[type.bodyTiny, styles.error]} accessibilityRole="alert" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderCurve: 'continuous',
    // Solid graphite like the app's other fields (search, phone number), no outline at rest: the
    // 1px ring was clipped unevenly by the web's squircle corners (bright on the left, faint on
    // the right, 2 Dec). The $ and the 0.00 say what it is; focus draws a full ring.
    backgroundColor: color.slab,
  },
  // The browser ring is off (noFocusRing), so focus draws its own, as the other fields do (WCAG 2.4.7).
  fieldFocus: { boxShadow: `inset 0 0 0 2px ${color.ink}` },
  // The flag red the app uses for "paid less than owed", as a ring so the field keeps its size.
  // The same 2pt as the focus ring: every ring on a field is 2pt.
  fieldError: { boxShadow: `inset 0 0 0 2px ${color.flag}` },
  dollar: { fontFamily: fontFamily.regular, fontSize: 17, color: color.sub },
  input: { flex: 1, minWidth: 0, fontFamily: fontFamily.regular, fontSize: 17, color: color.ink, ...noFocusRing },
  error: { color: color.flag },
});
