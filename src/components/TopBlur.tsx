import type { Animated } from 'react-native';

/** The blur under a kept page title: web only for now (no blur module in the native build). */
export function TopBlur(_: { height: number; clearFrom: number; shown: Animated.Value }) {
  return null;
}
