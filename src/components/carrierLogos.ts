import type { ImageSourcePropType } from 'react-native';

/**
 * Logos for the six popular carriers, from the team's Figma (Onboarding v3, E1 Pick company,
 * component "Carrier logo"). Exported at 3x with transparent backgrounds, then cropped to their
 * ink (J.B. Hunt had 12pt of empty space on top, so it sat low on its plate). Sizes give every
 * logo the same area, about 2400pt², capped at 32 tall and 112 wide, so a wide thin logo and a
 * tall one carry the same weight (Edward, 1 Dec).
 * Short names are the ones the Figma tiles use.
 */
/**
 * `nudge`: pt to move right so the mark itself is centered, not the mark plus its ® or ™
 * (measured: J.B. Hunt's ® pulls it 2.7pt left, Schneider's ™ 1.1pt).
 */
export const LOGOS: Record<string, { src: ImageSourcePropType; w: number; h: number; short: string; nudge?: number }> = {
  'Swift Transportation': { src: require('../../assets/carriers/swift.png'), w: 86, h: 28, short: 'Swift Transportation' },
  'Schneider National': { src: require('../../assets/carriers/schneider.png'), w: 110, h: 22, short: 'Schneider National', nudge: 1.1 },
  'J.B. Hunt Transport': { src: require('../../assets/carriers/jbhunt.png'), w: 97, h: 25, short: 'J.B. Hunt', nudge: 2.7 },
  'FedEx Freight': { src: require('../../assets/carriers/fedex-freight.png'), w: 74, h: 32, short: 'FedEx Freight' },
  'Werner Enterprises': { src: require('../../assets/carriers/werner.png'), w: 84, h: 29, short: 'Werner Enterprises' },
  'Prime Inc.': { src: require('../../assets/carriers/prime.png'), w: 88, h: 27, short: 'Prime Inc.' },
};
