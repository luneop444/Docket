import { LinearGradient } from 'expo-linear-gradient';
import { useState, type ReactNode } from 'react';
import { PixelRatio, Platform, StyleSheet, View } from 'react-native';
import { flagGlow, paidGlow, radius } from '../theme/tokens';

const web = Platform.OS === 'web';

/** The white glow inside every lime and red light (Edward, 4–5 Dec). To take it off everywhere: false. */
const HOT_EDGE = true;

/**
 * The fill turns whiter as it reaches the bottom edge, as in Edward's "24 mm/s" reference (4 Dec),
 * measured off it: the colour holds until the last tenth, then washes towards white, to about
 * half white (cream for lime, pale pink for red) right at the edge. To go back to the plain fill: false.
 */
const WHITE_FILL = true;
/** The light's colour mixed with white: share 0 is the colour, 1 is white. */
const toWhite = (rgb: string, share: number) =>
  rgb
    .split(',')
    .map((v) => Math.round(+v + (255 - +v) * share))
    .join(',');

/**
 * Lime light along a card's edges, faded out above `at` (a share of the card's height), as in the
 * Total Exposure reference: inner glows on a layer the card's shape, masked from clear at `at` to
 * full at `to`. Dark mode only (paidGlow is null in light). `small`: a tighter glow for a short card.
 * `tone`: lime (paid time, your company) or flag red (a card that needs you).
 * Web draws it with a CSS mask. The phone has none, so PhoneLight draws the same shadow in faded
 * slices. (The phone first drew a flat block of lime with a square top, which read as a glitch,
 * then a gradient band along the bottom edge only, 1 Dec.)
 * Put it first inside the card, so the content sits on top.
 */
/**
 * How the glow's masked layers are drawn in the glass's page picture. html2canvas can't draw a
 * CSS mask, so it drew the inset glow unfaded on every edge: a lime band down the card's left
 * side that isn't on screen, which the Scan settlement pill bent into half itself (Edward, 6
 * Dec). Leaving the layers out instead left the picture far dimmer than the screen, and the glass
 * flat. So the picture swaps each for what it looks like on screen: a band of the glow's colour
 * up from the card's bottom edge, full at the edge and gone 44pt up (the 40px glow, 4px rim).
 */
const inPicture = (rgb: string) => ({ dataSet: { pictureglow: `linear-gradient(to top, rgba(${rgb},0.95) 0px, rgba(${rgb},0.5) 12px, rgba(${rgb},0.15) 28px, rgba(${rgb},0) 44px)` } }) as object;

export function EdgeLight({ at, to, small, tone = 'lime', rim = true }: { at: number; to?: number; small?: boolean; tone?: 'lime' | 'flag'; rim?: boolean }) {
  const g = tone === 'flag' ? flagGlow : paidGlow;
  if (!g) return null;
  const a = Math.round(at * 100);
  const b = Math.round((to ?? at + (1 - at) * 0.55) * 100);
  const fade = `linear-gradient(to bottom, transparent ${a}%, black ${b}%)`;
  // The white glow ramps in from halfway up the light to full at the bottom edge, so the light gets
  // whiter the lower it goes.
  const hot = HOT_EDGE ? g.hot : null;
  const hotFrom = Math.round((a + b) / 2);
  const hotFade = `linear-gradient(to bottom, transparent ${hotFrom}%, black 100%)`;
  if (web) {
    return (
      <Glow g={g} at={at} rim={rim}>
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          styles.light,
          { boxShadow: small ? g.edgeSmall : g.edge, maskImage: fade, WebkitMaskImage: fade } as object,
        ]}
        {...inPicture(g.rgb)}
      />
      {hot ? (
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.light, { boxShadow: hot, maskImage: hotFade, WebkitMaskImage: hotFade } as object]}
          {...inPicture(g.rgb)}
        />
      ) : null}
      </Glow>
    );
  }
  return (
    <Glow g={g} at={at} rim={rim}>
      <PhoneLight at={a / 100} to={b / 100} shadow={small ? g.edgeSmall : g.edge} />
      {hot ? <PhoneLight at={hotFrom / 100} to={1} shadow={hot} /> : null}
    </Glow>
  );
}

/**
 * The rest of the light, from Edward's reference (1 Dec), measured off it: a rim on every edge,
 * the top too; and a fill that rises from the bottom, slow then fast. Softer than the reference,
 * so text stays readable: faint (about 4–10%) where text sits, 26–45% along the bottom edge, since a card can have a
 * link down there (the stop timeline's Fix it).
 * Same shape for lime and red. The fill starts no higher than the middle, so a card lit from near
 * its top (the flagged card) isn't flooded. Both are plain shadows and gradients, so the phone
 * draws them as the web does.
 */
function Glow({ g, at, rim, children }: { g: NonNullable<typeof flagGlow>; at: number; rim: boolean; children: ReactNode }) {
  // Toned down (Edward, 1 Dec: "not THAT much glow, don't let it be distracting or unreadable"):
  // the fill starts lower and stays faint where text sits, and only the last strip, the card's
  // bottom padding, gets bright.
  const from = Math.max(at, 0.6);
  const p = (t: number) => from + (1 - from) * t;
  const c = (o: number) => `rgba(${g.rgb},${o})`;
  return (
    <>
      {/* The card's corners clip a plain wrapper: the gradient itself has none, since the web's
          squircle corners clear the background image of anything rounded. */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.light, styles.clip]}>
        {WHITE_FILL ? (
          <LinearGradient
            colors={[c(0), c(0.04), c(0.1), c(0.26), `rgba(${toWhite(g.rgb, 0.2)},0.5)`, `rgba(${toWhite(g.rgb, 0.6)},0.88)`]}
            locations={[from, p(0.4), p(0.7), p(0.86), p(0.95), 1]}
            style={StyleSheet.absoluteFill}
          />
        ) : (
          <LinearGradient colors={[c(0), c(0.04), c(0.1), c(0.26), c(0.45)]} locations={[from, p(0.4), p(0.7), p(0.92), 1]} style={StyleSheet.absoluteFill} />
        )}
      </View>
      {children}
      {rim ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.light, { boxShadow: g.rim } as object]} /> : null}
    </>
  );
}

/** Slices the fade is drawn in on the phone: each is ~4% more light than the one above, below what the eye sees as a step. */
const STEPS = 24;

/**
 * The phone's version of the same light. React Native draws inset box shadows on iOS, so the glow
 * is the web's exact shadow. It has no CSS mask, so the fade from `at` to `to` is built from
 * horizontal slices of that glow, each clipped to its strip and a step more opaque than the one
 * above; below `to` it's at full strength. No colour is painted over the card, so it works on any
 * card surface.
 */
function PhoneLight({ at, to, shadow }: { at: number; to: number; shadow: string }) {
  const [h, setH] = useState(0);
  const slices: { top: number; height: number; opacity: number }[] = [];
  if (h) {
    // Edges snapped to whole device pixels and shared by neighbouring strips: a strip that ends
    // between pixels is anti-aliased, and that half-lit row shows as a line across the light.
    const edge = (i: number) => PixelRatio.roundToNearestPixel((at + ((to - at) * i) / STEPS) * h);
    for (let i = 0; i < STEPS; i++) slices.push({ top: edge(i), height: edge(i + 1) - edge(i), opacity: (i + 0.5) / STEPS });
    slices.push({ top: edge(STEPS), height: h - edge(STEPS), opacity: 1 });
  }
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.light, styles.clip]} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
      {slices.map((s, i) => (
        <View key={i} style={[styles.slice, { top: s.top, height: s.height, opacity: s.opacity }]}>
          <View style={[styles.light, { position: 'absolute', left: 0, right: 0, top: -s.top, height: h, boxShadow: shadow } as object]} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  light: { borderRadius: radius.card },
  clip: { overflow: 'hidden' },
  slice: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
});
