import type { Animated } from 'react-native';

/** The blur under a kept page title: web only for now (no blur module in the native build). */
export function TopBlur(_: { height: number; statusBottom: number; titleMiddle: number; shown?: Animated.Value; tint?: string }) {
  return null;
}
