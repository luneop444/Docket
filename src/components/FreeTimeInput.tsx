import { useRef, useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputInstance } from 'react-native';
import { dur } from '../logic/format';
import { color, type } from '../theme/tokens';
import { Stepper } from './RuleEditor';
import { noFocusRing, T } from './ui';

/**
 * Free time, any length (Luna, 2 Dec): a − / + stepper in 15-minute steps, and tapping the time
 * turns it into hour and minute boxes on the number pad, for a length like 1h 20m. Leaving both
 * boxes puts the stepper back. `value` is null until the driver gives it (setup asks; it doesn't
 * assume).
 */
const STEP = 15;
const MAX = 12 * 60;
const clamp = (m: number) => Math.max(0, Math.min(MAX, m));

export function FreeTimeInput({ value, onChange }: { value: number | null; onChange: (m: number) => void }) {
  const [typing, setTyping] = useState(false);
  if (typing) return <TypedInput value={value} onChange={onChange} onDone={() => setTyping(false)} />;
  return (
    <Stepper
      label="free time"
      value={value == null ? 'Set' : dur(value)}
      onMinus={() => onChange(clamp((value ?? 120) - STEP))}
      onPlus={() => onChange(clamp((value ?? 105) + STEP))}
      onValuePress={() => setTyping(true)}
      valueHint="Tap to type it"
    />
  );
}

/** Hours and minutes on the number pad. Done (or leaving both boxes) goes back to the stepper. */
function TypedInput({ value, onChange, onDone }: { value: number | null; onChange: (m: number) => void; onDone: () => void }) {
  const [h, setH] = useState(value == null ? '' : String(Math.floor(value / 60)));
  const [m, setM] = useState(value == null ? '' : String(value % 60).padStart(2, '0'));
  const inside = useRef(0);
  const minutes = useRef<TextInputInstance>(null);
  const commit = (hh: string, mm: string) => {
    if (hh === '' && mm === '') return;
    onChange(clamp((Number(hh) || 0) * 60 + Math.min(59, Number(mm) || 0)));
  };
  // Focus moving from hours to minutes blurs one and focuses the other: wait a beat before closing.
  const enter = () => (inside.current += 1);
  const leave = () => {
    inside.current -= 1;
    setTimeout(() => {
      if (inside.current <= 0) onDone();
    }, 50);
  };
  return (
    <View style={styles.typed}>
      <Unit
        label="hours"
        value={h}
        placeholder="2"
        autoFocus
        onFocus={enter}
        onBlur={leave}
        onSubmit={() => minutes.current?.focus()}
        onChange={(v) => {
          const c = v.replace(/\D/g, '').slice(0, 2);
          setH(c);
          commit(c, m);
          if (c.length === 2) minutes.current?.focus();
        }}
      />
      <Unit
        ref={minutes}
        label="minutes"
        value={m}
        placeholder="00"
        onFocus={enter}
        onBlur={leave}
        onSubmit={onDone}
        onChange={(v) => {
          const c = v.replace(/\D/g, '').slice(0, 2);
          setM(c);
          commit(h, c);
        }}
      />
    </View>
  );
}

function Unit({
  ref,
  label,
  value,
  placeholder,
  autoFocus,
  onChange,
  onFocus,
  onBlur,
  onSubmit,
}: {
  ref?: React.Ref<TextInputInstance>;
  label: 'hours' | 'minutes';
  value: string;
  placeholder: string;
  autoFocus?: boolean;
  onChange: (v: string) => void;
  onFocus: () => void;
  onBlur: () => void;
  onSubmit: () => void;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.unit, focused && styles.unitFocus]}>
      <TextInput
        ref={ref}
        value={value}
        onChangeText={onChange}
        onFocus={() => {
          setFocused(true);
          onFocus();
        }}
        onBlur={() => {
          setFocused(false);
          onBlur();
        }}
        onSubmitEditing={onSubmit}
        autoFocus={autoFocus}
        placeholder={placeholder}
        placeholderTextColor={color.sub}
        keyboardType="number-pad"
        returnKeyType={label === 'hours' ? 'next' : 'done'}
        selectTextOnFocus
        accessibilityLabel={`Free time, ${label}`}
        style={styles.unitInput}
      />
      <T v="bodySmall" c={color.sub}>{label === 'hours' ? 'h' : 'm'}</T>
    </View>
  );
}

const styles = StyleSheet.create({
  typed: { flexDirection: 'row', gap: 10, marginTop: 10 },
  unit: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 52,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderCurve: 'continuous',
    backgroundColor: color.slab,
  },
  unitFocus: { boxShadow: `inset 0 0 0 2px ${color.ink}` },
  unitInput: { ...type.numberS, flex: 1, minWidth: 0, color: color.ink, fontVariant: ['tabular-nums'], ...noFocusRing },
});
