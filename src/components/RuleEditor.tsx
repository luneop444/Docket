import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { tick } from '../logic/haptics';
import { useStore } from '../state/AppStore';
import type { Rules } from '../logic/detention';
import { color, protoColor, type } from '../theme/tokens';
import { FreeTimeInput } from './FreeTimeInput';
import { MinusIcon, PlusIcon } from './Icons';
import { RollText } from './RollText';
import { Tappable } from './Tappable';
import { useReduceMotion } from './stepMotion';
import { useRepeat } from './useRepeat';
import { noFocusRing, Option, Row, T } from './ui';

/** − value + control (rules rate, Fix a time). */
export function Stepper({
  value,
  onMinus,
  onPlus,
  label = 'value',
  onValuePress,
  valueHint,
}: {
  value: string;
  onMinus: () => void;
  onPlus: () => void;
  /** Tapping the value itself (free time: type an exact length). */
  onValuePress?: () => void;
  valueHint?: string;
  /** What the number is ("pay rate"), so the buttons say "Lower pay rate", not just "Less". */
  label?: string;
}) {
  const minus = useRepeat(() => {
    tick();
    onMinus();
  });
  const plus = useRepeat(() => {
    tick();
    onPlus();
  });
  return (
    <View style={styles.stepper}>
      <Tappable accessibilityRole="button" accessibilityLabel={`Lower ${label}`} accessibilityHint={value} {...minus} instant style={styles.stepBtn}>
        <MinusIcon />
      </Tappable>
      {onValuePress ? (
        <Tappable
          accessibilityRole="button"
          accessibilityLabel={`${label}, ${value}`}
          accessibilityHint={valueHint}
          onPress={onValuePress}
          highlight="fade"
          give={1}
          style={styles.stepValueBox}
        >
          <RollText text={value} style={[type.numberS, styles.stepValue]} />
          {valueHint ? <T v="bodyTiny">{valueHint}</T> : null}
        </Tappable>
      ) : (
        <View style={styles.stepValueBox} accessibilityLiveRegion="polite">
          <RollText text={value} style={[type.numberS, styles.stepValue]} />
        </View>
      )}
      <Tappable accessibilityRole="button" accessibilityLabel={`Raise ${label}`} accessibilityHint={value} {...plus} instant style={styles.stepBtn}>
        <PlusIcon />
      </Tappable>
    </View>
  );
}

/** Slides like an iOS switch (knob and track together, 200 ms); Reduce Motion just switches. */
export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  const reduce = useReduceMotion();
  const [x] = useState(() => new Animated.Value(on ? 1 : 0));
  useEffect(() => {
    if (reduce) {
      x.setValue(on ? 1 : 0);
      return;
    }
    Animated.timing(x, { toValue: on ? 1 : 0, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [on, reduce, x]);
  // On is lime, as iOS colours an on switch: white read like the selected pill beside it (Edward,
  // 3 Dec). The knob is white, as iOS's (Edward, 6 Dec). White on lime is only 1.2:1, so its shadow
  // draws its edge there; the state itself reads from the track, lime against the page at 14.8:1.
  const bg = x.interpolate({ inputRange: [0, 1], outputRange: [color.track, color.signal] });
  const left = x.interpolate({ inputRange: [0, 1], outputRange: [SW_IN, SW_W - SW_IN - KNOB_W] });
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      // The web build drops accessibilityState: aria-checked is what a screen reader reads there.
      aria-checked={on}
      // The track is 28 tall; this keeps the target at least 44.
      hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
      onPress={() => {
        tick();
        onChange(!on);
      }}
    >
      <Animated.View style={[styles.switch, { backgroundColor: bg }]}>
        <Animated.View style={[styles.knob, { left }]} />
      </Animated.View>
    </Pressable>
  );
}

/**
 * The iOS 26 switch's shape (Edward's screenshot, 6 Dec, measured at 3x: track 189 by 84, thumb
 * 109 by 71, 6 to 7 in from the edge): a 63 by 28 track, a 37 by 24 capsule thumb, 2 in.
 */
const SW_W = 63;
const SW_H = 28;
const SW_IN = 2;
const KNOB_W = 37;

export function RuleSection({ children, last }: { children: React.ReactNode; last?: boolean }) {
  return <View style={[styles.rule, last && styles.ruleLast]}>{children}</View>;
}

/**
 * The four detention rules, editable (Figma v1 05 Edit rules / 19 Your rules). In setup, `unset`
 * names the rules the driver hasn't given yet: those show no answer, rather than a default that
 * reads like their company's rule. `onSet` hears each one as it's given.
 */
export function RuleEditor({ unset, onSet }: { unset?: Set<keyof Rules>; onSet?: (k: keyof Rules) => void } = {}) {
  const { s, a } = useStore();
  const r = s.rules;
  const blank = (k: keyof Rules) => !!unset?.has(k);
  const set = <K extends keyof Rules>(k: K, v: Rules[K]) => {
    a.setRule(k, v);
    onSet?.(k);
  };
  return (
    <View>
      <RuleSection>
        {/* The control shows the value; no copy of it beside the title. */}
        <T v="bodyStrong">Free time</T>
        <View style={styles.chips}>
          <FreeTimeInput value={blank('free') ? null : r.free} onChange={(m) => set('free', m)} />
        </View>
      </RuleSection>
      <RuleSection>
        <T v="bodyStrong">Clock starts at</T>
        {/* An either/or about the driver's policy: two rows to choose from, each saying when the
            clock actually starts. */}
        <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel="Clock starts at">
          <Option radio label="Arrival" sub="When you pull in" selected={!blank('start') && r.start === 'arrival'} onPress={() => set('start', 'arrival')} />
          <Option radio label="Appointment time" sub="Arriving early doesn’t count" selected={!blank('start') && r.start === 'appt'} onPress={() => set('start', 'appt')} />
        </View>
      </RuleSection>
      <RuleSection>
        <Row style={styles.ruleHead}>
          <T v="bodyStrong">Pay per hour after free time</T>
        </Row>
        {/* Typed, everywhere: a plain number with $ before and /hr after. Typing 30 means $30/hr
            (it was a banking-style field, where 30 came out as $0.30). */}
        <RateField value={blank('rate') ? null : r.rate} onChange={(n) => set('rate', n)} />
      </RuleSection>
      <RuleSection last>
        <Row style={styles.ruleHead}>
          <View style={{ flex: 1 }}>
            <T v="bodyStrong">Off-duty breaks still count</T>
          </View>
          {unset ? null : (
            <Switch label="Off-duty breaks still count" on={r.breaksCount} onChange={(v) => a.setRule('breaksCount', v)} />
          )}
        </Row>
        {unset ? (
          // In setup an answer is asked for, not assumed: a switch is always on or off.
          <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel="Off-duty breaks still count">
            <Option radio label="Yes" sub="Breaks are paid as detention" selected={!blank('breaksCount') && r.breaksCount} onPress={() => set('breaksCount', true)} />
            <Option radio label="No" sub="Breaks are taken out" selected={!blank('breaksCount') && !r.breaksCount} onPress={() => set('breaksCount', false)} />
          </View>
        ) : null}
      </RuleSection>
    </View>
  );
}

/** Pay per hour, typed: digits and one decimal point, shown as $ __ /hr. */
function RateField({ value, onChange }: { value: number | null; onChange: (n: number) => void }) {
  const [text, setText] = useState(value == null ? '' : String(value));
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.rate, focused && styles.rateFocus]}>
      <T v="body" c={color.sub}>$</T>
      <TextInput
        value={text}
        onChangeText={(v) => {
          const c = v.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1').replace(/^(\d*\.\d{0,2}).*$/, '$1');
          setText(c);
          const n = parseFloat(c);
          if (Number.isFinite(n)) onChange(n);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          // 28.5 reads as $28.50 once you leave the field; whole dollars stay whole (30).
          if (text.includes('.')) setText(parseFloat(text || '0').toFixed(2));
        }}
        placeholder="0"
        placeholderTextColor={color.sub}
        keyboardType="decimal-pad"
        inputMode="decimal"
        accessibilityLabel="Pay per hour after free time, in dollars"
        style={styles.rateInput}
      />
      <T v="body" c={color.sub}>/hr</T>
    </View>
  );
}

const styles = StyleSheet.create({
  rule: { paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: color.line },
  ruleLast: { borderBottomWidth: 0 },
  ruleHead: { minHeight: 28 },
  chips: { marginTop: 10 },
  rate: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 52, marginTop: 10, paddingHorizontal: 16, borderRadius: 16, borderCurve: 'continuous', backgroundColor: color.slab },
  rateFocus: { boxShadow: `inset 0 0 0 2px ${color.ink}` },
  rateInput: { ...type.numberS, flex: 1, minWidth: 0, color: color.ink, fontVariant: ['tabular-nums'], ...noFocusRing },
  choices: { marginTop: 10, gap: 8 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  stepBtn: {
    width: 52,
    height: 44,
    borderRadius: 22,
    backgroundColor: color.raise2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepPressed: { backgroundColor: color.signal },
  stepValueBox: { flex: 1, alignItems: 'center' },
  stepValue: { color: color.ink, fontVariant: ['tabular-nums'] },
  // Off track uses `track` (3.06:1 on white) so the off switch is visible (WCAG 1.4.11); raise2 was 1.2:1.
  switch: { width: SW_W, height: SW_H, borderRadius: SW_H / 2, borderCurve: 'continuous', backgroundColor: color.track },
  knob: {
    position: 'absolute',
    top: SW_IN,
    left: SW_IN,
    width: KNOB_W,
    height: SW_H - SW_IN * 2,
    borderRadius: (SW_H - SW_IN * 2) / 2,
    borderCurve: 'continuous',
    backgroundColor: '#FFFFFF',
    boxShadow: `0 1px 3px ${protoColor.knobShadow}`,
  },
});
