import { Image, StyleSheet, View } from 'react-native';
import { color } from '../theme/tokens';
import { LOGOS } from './carrierLogos';

/** Plate for a company's logo, and the box the logo fits in, in points. */
// 8pt of plate on every side at the most: wide wordmarks had 5 at the sides and 8 or more above.
export const MARK_W = 68;
export const MARK_H = 44;
const INK_W = MARK_W - 16;
const INK_H = MARK_H - 16;
/** Every logo gets about this much area, so a wide thin wordmark and a squarish badge weigh the same. */
const INK_AREA = 820;

/**
 * The company's logo on its plate (Edward, 2 Dec): drivers know carriers by the branding on the
 * trailers around them, so the logo finds a row faster than its name. The same plate in the
 * Companies list and at the top of a company's page, so the page reads as the row you tapped.
 */
export function CompanyMark({ name }: { name: string }) {
  const l = LOGOS[name];
  if (!l) return null;
  const s = Math.min(INK_W / l.w, INK_H / l.h, Math.sqrt(INK_AREA / (l.w * l.h)));
  const w = l.w * s;
  return (
    <View style={[styles.mark, l.plate === 'dark' && styles.markDark]}>
      <Image
        source={l.src}
        style={{ width: w, height: l.h * s, transform: [{ translateX: (l.nudge ?? 0) * (w / l.w) }] }}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { width: MARK_W, height: MARK_H, borderRadius: 12, borderCurve: 'continuous', backgroundColor: color.logoPlate, alignItems: 'center', justifyContent: 'center' },
  markDark: { backgroundColor: color.logoPlateDark },
});
