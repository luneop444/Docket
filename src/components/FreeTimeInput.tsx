import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { dur, durShort } from '../logic/format';
import { color, type } from '../theme/tokens';
import { Stepper } from './RuleEditor';
import { noFocusRing, Seg, T } from './ui';

/**
 * Free time, any length (Luna, 2 Dec: the four fixed choices left out in-between times like
 * 1h 45m). Four ways to enter it, to compare on /edit-rules?ft=a|b|c|d:
 * - a: the common lengths, plus Other, which opens a 15-minute stepper
 * - b: a stepper only, in 15-minute steps
 * - c: hours and minutes typed in
 * - d: hours and quarter-hours as two rows of choices
 * `value` is null until the driver gives it (setup asks; it doesn't assume).
 */
export type FreeTimeStyle = 'a' | 'b' | 'c' | 'd';

const STEP = 15;
const MAX = 8 * 60;
const COMMON = [60, 120, 180];
const clamp = (m: number) => Math.max(0, Math.min(MAX, m));

export function FreeTimeInput({ kind, value, onChange }: { kind: FreeTimeStyle; value: number | null; onChange: (m: number) => void }) {
  if (kind === 'b') return <StepperInput value={value} onChange={onChange} />;
  if (kind === 'c') return <TypedInput value={value} onChange={onChange} />;
  if (kind === 'd') return <QuarterInput value={value} onChange={onChange} />;
  return <CommonOrOther value={value} onChange={onChange} />;
}

/** a: 1h, 2h, 3h cover most policies; Other opens a stepper for anything else. */
function CommonOrOther({ value, onChange }: { value: number | null; onChange: (m: number) => void }) {
  const [other, setOther] = useState(value != null && !COMMON.includes(value));
  const picked = other ? 'other' : value != null && COMMON.includes(value) ? String(value) : null;
  return (
    <View style={styles.gap}>
      <Seg
        label="Free time"
        options={[...COMMON.map((m) => ({ key: String(m), label: durShort(m) })), { key: 'other', label: 'Other' }]}
        value={picked}
        onChange={(k) => {
          if (k === 'other') {
            setOther(true);
            onChange(value ?? 90);
          } else {
            setOther(false);
            onChange(Number(k));
          }
        }}
      />
      {other ? <StepperInput value={value} onChange={onChange} /> : null}
    </View>
  );
}

/** b: one control, any length, a quarter hour per tap (hold to repeat). */
function StepperInput({ value, onChange }: { value: number | null; onChange: (m: number) => void }) {
  return (
    <Stepper
      label="free time"
      value={value == null ? 'Set' : dur(value)}
      onMinus={() => onChange(clamp((value ?? 120) - STEP))}
      onPlus={() => onChange(clamp((value ?? 105) + STEP))}
    />
  );
}

/** c: hours and minutes typed on the number pad, as written in the policy. */
function TypedInput({ value, onChange }: { value: number | null; onChange: (m: number) => void }) {
  const [h, setH] = useState(value == null ? '' : String(Math.floor(value / 60)));
  const [m, setM] = useState(value == null ? '' : String(value % 60).padStart(2, '0'));
  const commit = (hh: string, mm: string) => {
    if (hh === '' && mm === '') return;
    onChange(clamp((Number(hh) || 0) * 60 + Math.min(59, Number(mm) || 0)));
  };
  return (
    <View style={styles.typed}>
      <Unit
        label="hours"
        value={h}
        placeholder="2"
        onChange={(v) => {
          const c = v.replace(/\D/g, '').slice(0, 1);
          setH(c);
          commit(c, m);
        }}
      />
      <Unit
        label="minutes"
        value={m}
        placeholder="00"
        onChange={(v) => {
          const c = v.replace(/\D/g, '').slice(0, 2);
          setM(c);
          commit(h, c);
        }}
      />
    </View>
  );
}

function Unit({ label, value, placeholder, onChange }: { label: string; value: string; placeholder: string; onChange: (v: string) => void }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.unit, focused && styles.unitFocus]}>
      <TextInput
        value={value}
        onChangeText={onChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        placeholderTextColor={color.sub}
        keyboardType="number-pad"
        accessibilityLabel={`Free time, ${label}`}
        style={styles.unitInput}
      />
      <T v="bodySmall" c={color.sub}>{label === 'hours' ? 'h' : 'm'}</T>
    </View>
  );
}

/** d: pick the hours, then the quarter hour. Every 15-minute length, no typing. */
function QuarterInput({ value, onChange }: { value: number | null; onChange: (m: number) => void }) {
  const h = value == null ? null : Math.floor(value / 60);
  const q = value == null ? null : value % 60;
  return (
    <View style={styles.gap}>
      <Seg
        label="Free time, hours"
        options={[0, 1, 2, 3, 4].map((n) => ({ key: String(n), label: `${n}h` }))}
        value={h == null ? null : String(Math.min(4, h))}
        onChange={(k) => onChange(Number(k) * 60 + (q ?? 0))}
      />
      <Seg
        label="Free time, minutes"
        options={[0, 15, 30, 45].map((n) => ({ key: String(n), label: `${String(n).padStart(2, '0')}m` }))}
        value={q == null ? null : String(q - (q % 15))}
        onChange={(k) => onChange((h ?? 0) * 60 + Number(k))}
      />
    </View>
  );
}

/** Lets a screen read ?ft= without importing the router here. */
export const asFreeTimeStyle = (v: unknown): FreeTimeStyle => (v === 'b' || v === 'c' || v === 'd' ? v : 'a');

const styles = StyleSheet.create({
  gap: { gap: 10 },
  typed: { flexDirection: 'row', gap: 10 },
  unit: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 52,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderCurve: 'continuous',
    backgroundColor: color.raise2,
  },
  unitFocus: { boxShadow: `inset 0 0 0 2px ${color.ink}` },
  unitInput: { ...type.numberS, flex: 1, minWidth: 0, color: color.ink, fontVariant: ['tabular-nums'], ...noFocusRing },
});

