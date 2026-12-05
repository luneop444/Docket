import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Platform, StyleSheet, View } from 'react-native';
import { color } from '../theme/tokens';

/**
 * A pane of glass filling its parent (Your times, lifted off Today). On an iPhone with Liquid
 * Glass, the system's own, as the tab bar and the A–Z bubble use; elsewhere the dense glass.
 */
export function LiquidPane(_: { radius?: number; build?: boolean; topOnly?: boolean }) {
  if (Platform.OS === 'ios' && isLiquidGlassAvailable()) {
    return <GlassView glassEffectStyle="regular" style={StyleSheet.absoluteFill} pointerEvents="none" />;
  }
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color.bar }]} />;
}
