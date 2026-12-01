import { LinearGradient } from 'expo-linear-gradient';
import { Platform, StyleSheet, View } from 'react-native';
import { flagGlow, paidGlow, radius } from '../theme/tokens';

const web = Platform.OS === 'web';

/**
 * Lime light along a card's edges, faded out above `at` (a share of the card's height), as in the
 * Total Exposure reference: inner glows on a layer the card's shape, masked from clear at `at` to
 * full at `to`. Dark mode only (paidGlow is null in light). `small`: a tighter glow for a short card.
 * `tone`: lime (paid time, your company) or flag red (a card that needs you).
 * Web draws it exactly. The phone has no CSS mask, so it draws the light as a soft gradient band
 * along the bottom edge, clipped to the card's corners. (It
 * was a flat block of lime with a square top, which read as a glitch on the iPhone, 1 Dec.)
 * Put it first inside the card, so the content sits on top.
 */
export function EdgeLight({ at, to, small, tone = 'lime' }: { at: number; to?: number; small?: boolean; tone?: 'lime' | 'flag' }) {
  const g = tone === 'flag' ? flagGlow : paidGlow;
  if (!g) return null;
  const a = Math.round(at * 100);
  const b = Math.round((to ?? at + (1 - at) * 0.55) * 100);
  const fade = `linear-gradient(to bottom, transparent ${a}%, black ${b}%)`;
  if (web) {
    return (
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          styles.light,
          { boxShadow: small ? g.edgeSmall : g.edge, maskImage: fade, WebkitMaskImage: fade } as object,
        ]}
      />
    );
  }
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.light, styles.clip]}>
      {/* A band along the bottom edge, as deep as the web glow reaches (60, or 40 when small),
          so the lime stays at the edge and never sits behind the card's text. */}
      <LinearGradient colors={[g.clear, g.soft, g.full]} locations={[0, 0.55, 1]} style={[styles.band, { height: small ? 40 : 60 }]} />
    </View>
  );
}

const styles = StyleSheet.create({ light: { borderRadius: radius.card }, clip: { overflow: 'hidden' }, band: { position: 'absolute', left: 0, right: 0, bottom: 0 } });
