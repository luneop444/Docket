import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { color, paidGlow } from '../theme/tokens';
import { EdgeLight } from './EdgeLight';
import { ChevronRight } from './Icons';
import { Tappable } from './Tappable';

/**
 * Figma "v8 · Docket dark" pieces (Luna, 30 Nov): only rows that open something get a slab and
 * a round go button; facts stay flat on the page.
 */

/** Round go button. It's a cue, not its own target: the whole row or card is the tap. */
export function Go({ size = 36, tone = 'slab' }: { size?: number; tone?: 'slab' | 'white' | 'ink' }) {
  const bg = tone === 'white' ? color.tile : tone === 'ink' ? color.onTile : color.slab2;
  const fg = tone === 'slab' ? color.ink : tone === 'white' ? color.onTile : color.tile;
  return (
    <View style={[styles.go, { width: size, height: size, borderRadius: size / 2, backgroundColor: bg }]}>
      <ChevronRight size={Math.round(size * 0.5)} c={fg} />
    </View>
  );
}

/** A row you can open: a graphite pill, the content, a round go button. */
export function SlabRow({
  onPress,
  accessibilityLabel,
  children,
  trailing,
}: {
  onPress: () => void;
  accessibilityLabel?: string;
  children: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <Tappable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={styles.slab}>
      <View style={styles.body}>{children}</View>
      {trailing}
      <Go />
    </Tappable>
  );
}

/** A big figure with its tail dimmer: $139.00, $30/hr. `split` is where the dim part starts. */
export function Figure({ text, split, style, dim = color.unit }: { text: string; split: number; style: StyleProp<TextStyle>; dim?: string }) {
  return (
    <Text style={style} numberOfLines={1} adjustsFontSizeToFit accessibilityRole="text">
      {text.slice(0, split)}
      <Text style={{ color: dim }}>{text.slice(split)}</Text>
    </Text>
  );
}

export const slabGap: ViewStyle = { gap: 10 };

/**
 * The one lit card on a screen (Edward's lime edge light): money that's yours, or counting now.
 * Never on a red state, a button or a photo. Keep text out of the bottom third, where the light is.
 * `tone="paid"` is the solid lime card for money that came in, with no light.
 */
export function GlowCard({ children, tone = 'lit', style }: { children: ReactNode; tone?: 'lit' | 'plain' | 'paid'; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.glow, tone === 'lit' && paidGlow?.card, tone === 'paid' && styles.paid, style]}>
      {tone === 'lit' ? <EdgeLight at={0.55} to={1} small /> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  go: { alignItems: 'center', justifyContent: 'center' },
  slab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 72,
    paddingLeft: 20,
    paddingRight: 16,
    paddingVertical: 14,
    borderRadius: 24,
    borderCurve: 'continuous',
    backgroundColor: color.slab,
  },
  body: { flex: 1, minWidth: 0, gap: 2 },
  glow: { padding: 20, paddingBottom: 30, borderRadius: 32, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: color.slab },
  paid: { backgroundColor: color.signal, paddingBottom: 20 },
});
