import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { glass } from '../theme/tokens';

/**
 * Off the web: on an iPhone with Liquid Glass, the system's own (GlassView), as the tab bar and
 * the A–Z bubble use, so every glass pill matches them (Edward, 2 Dec: "like the rest of my
 * system"). Elsewhere, plain glass views (tint, edge, lift, rims).
 */
export function LiquidGroup({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center' }} pointerEvents="box-none">{children}</View>;
}

export function LiquidPill({ w, h, on = true, children }: { w: number; h: number; on?: boolean; children: ReactNode }) {
  const shape = { width: w, height: h, borderRadius: h / 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' } as const;
  if (on && Platform.OS === 'ios' && isLiquidGlassAvailable()) {
    return (
      <GlassView glassEffectStyle="regular" isInteractive style={shape}>
        {children}
      </GlassView>
    );
  }
  return <View style={[on ? glass : null, shape]}>{children}</View>;
}
