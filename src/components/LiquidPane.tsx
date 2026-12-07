import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Platform, StyleSheet, View } from 'react-native';
import { color } from '../theme/tokens';

/**
 * A pane of glass filling its parent (Your times, lifted off Today). On an iPhone with Liquid
 * Glass, the system's own, as the tab bar and the A–Z bubble use; elsewhere the dense glass.
 */
export function LiquidPane(_: { radius?: number; build?: boolean; rim?: boolean; tint?: string; frost?: number; clip?: string }) {
  if (Platform.OS === 'ios' && isLiquidGlassAvailable()) {
    return <GlassView glassEffectStyle="regular" style={StyleSheet.absoluteFill} pointerEvents="none" />;
  }
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color.bar }]} />;
}

/** The rims a pane-shaped parent draws itself: none here, the system glass has its own. */
export const PANE_RIM = 'none';
