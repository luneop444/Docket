import { Platform, StyleSheet, View } from 'react-native';
import { paidGlow, radius } from '../theme/tokens';

const web = Platform.OS === 'web';

/**
 * Lime light along a card's edges, faded out above `at` (a share of the card's height), as in the
 * Total Exposure reference: inner glows on a layer the card's shape, masked from clear at `at` to
 * full at `to`. Dark mode only (paidGlow is null in light). `small`: a tighter glow for a short card.
 * Web draws it exactly; native, which has no CSS mask, gets a plain lime wash from `at` down.
 * Put it first inside the card, so the content sits on top.
 */
export function EdgeLight({ at, to, small }: { at: number; to?: number; small?: boolean }) {
  if (!paidGlow) return null;
  const a = Math.round(at * 100);
  const b = Math.round((to ?? at + (1 - at) * 0.55) * 100);
  const fade = `linear-gradient(to bottom, transparent ${a}%, black ${b}%)`;
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        styles.light,
        web
          ? ({ boxShadow: small ? paidGlow.edgeSmall : paidGlow.edge, maskImage: fade, WebkitMaskImage: fade } as object)
          : { top: `${a}%`, backgroundColor: paidGlow.fill, borderTopLeftRadius: 0, borderTopRightRadius: 0 },
      ]}
    />
  );
}

const styles = StyleSheet.create({ light: { borderRadius: radius.card } });
