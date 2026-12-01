import Svg, { Path, Rect } from 'react-native-svg';
import { color } from '../theme/tokens';
import { HIDDEN } from './Icons';

/**
 * Docket's logo (Figma, Logo page: "Logo · U4"): one solid lime hourglass with round, smoothed
 * corners. The path is the Figma vector exported as is, in a 124 × 240 box.
 */
const HOURGLASS =
  'M22.3256 82.1687C10.9695 68.0681 5.29137 61.0178 3.07737 55.6687C-6.07801 33.5492 5.97092 8.37469 28.9408 1.63083C34.4955 0 43.548 0 61.6529 0C79.7578 0 88.8103 0 94.365 1.63083C117.335 8.37469 129.384 33.5492 120.228 55.6687C118.014 61.0178 112.336 68.0681 100.98 82.1687L89.6359 96.2544C83.8381 103.453 80.9392 107.053 79.4834 110.92C77.2799 116.773 77.2799 123.227 79.4834 129.08C80.9392 132.947 83.8381 136.547 89.6359 143.746L100.98 157.831C112.336 171.932 118.014 178.982 120.228 184.331C129.384 206.451 117.335 231.625 94.365 238.369C88.8103 240 79.7578 240 61.6529 240C43.548 240 34.4955 240 28.9408 238.369C5.97092 231.625 -6.07801 206.451 3.07737 184.331C5.29137 178.982 10.9695 171.932 22.3256 157.831L33.6698 143.746C39.4677 136.547 42.3666 132.947 43.8224 129.08C46.0259 123.227 46.0259 116.773 43.8224 110.92C42.3666 107.053 39.4677 103.453 33.6699 96.2544L22.3256 82.1687Z';
const W = 124;
const H = 240;

/** The hourglass alone, `height` tall. Lime by default. */
export function LogoMark({ height = 22, c = color.signal }: { height?: number; c?: string }) {
  return (
    <Svg width={(height * W) / H} height={height} viewBox={`0 0 ${W} ${H}`} {...HIDDEN}>
      <Path d={HOURGLASS} fill={c} />
    </Svg>
  );
}

/** The app icon: the lime hourglass on the dark tile, `size` square, for notifications and the lock screen. */
export function AppIcon({ size = 24 }: { size?: number }) {
  // Same proportions as the 1024 icon: the hourglass is 596 tall, the tile's corners 230.
  const h = size * (596 / 1024);
  const w = (h * W) / H;
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} {...HIDDEN}>
      <Rect width={size} height={size} rx={size * 0.225} fill="#151515" />
      <Path d={HOURGLASS} fill="#D4F54C" transform={`translate(${(size - w) / 2} ${(size - h) / 2}) scale(${h / H})`} />
    </Svg>
  );
}
