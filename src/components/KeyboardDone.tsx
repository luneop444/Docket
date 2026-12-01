import { useEffect, useState, useSyncExternalStore } from 'react';
import { Keyboard, Platform, StyleSheet, View } from 'react-native';
import { Button } from './ui';

/**
 * A Done button over the keyboard, for fields whose iPhone keypad has no return key (the number
 * and phone pads). A field calls `showDone` on focus with what Done should do, and `hideDone` on
 * blur; one bar, mounted at the root, floats just above the keyboard while such a field has it.
 * Android's number pad has its own done key, and the web has Enter, so the bar is iPhone only.
 */
type Target = { done?: () => void };
let current: Target | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};

export function showDone(target: Target) {
  current = target;
  emit();
}

export function hideDone(target: Target) {
  if (current !== target) return;
  current = null;
  emit();
}

export const needsDone = Platform.OS === 'ios';

export function KeyboardDoneBar() {
  const target = useSyncExternalStore(subscribe, () => current);
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (!needsDone) return;
    const show = Keyboard.addListener('keyboardWillShow', (e) => setHeight(e.endCoordinates.height));
    const change = Keyboard.addListener('keyboardWillChangeFrame', (e) => setHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardWillHide', () => setHeight(0));
    return () => {
      show.remove();
      change.remove();
      hide.remove();
    };
  }, []);
  if (!needsDone || !target || height <= 0) return null;
  return (
    <View pointerEvents="box-none" style={[styles.bar, { bottom: height + 8 }]}>
      <Button
        label="Done"
        small
        onPress={() => {
          const t = current;
          Keyboard.dismiss();
          t?.done?.();
        }}
        style={styles.done}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 0, right: 16, alignItems: 'flex-end', zIndex: 60 },
  done: { paddingHorizontal: 20 },
});
