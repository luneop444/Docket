import type { ImageSourcePropType } from 'react-native';

/**
 * Logos for the six popular carriers, from the team's Figma (Onboarding v3, E1 Pick company,
 * component "Carrier logo"). Exported at 3x with transparent backgrounds, then cropped to their
 * ink (J.B. Hunt had 12pt of empty space on top, so it sat low on its plate). Sizes give every
 * logo the same area, about 2400pt², capped at 32 tall and 112 wide, so a wide thin logo and a
 * tall one carry the same weight (Edward, 1 Dec).
 * Short names are the ones the Figma tiles use. `list`: shorter still, for list rows where the
 * name shares its line with a rate and would wrap (Companies, Edward, 6 Dec).
 */
/**
 * `nudge`: pt to move right so the mark itself is centered, not the mark plus its ® or ™
 * (measured 2 Dec on the files at 3x: J.B. Hunt's ® pulls it 2.7pt left, Schneider's ™ 2.2pt, FedEx's ® 3.5pt;
 * among the rest, Covenant, Ryder, Sysco, Crete, ABF and Southeastern carry a ® or ™ past the mark).
 */
export const LOGOS: Record<string, { src: ImageSourcePropType; w: number; h: number; short: string; nudge?: number; plate?: 'dark'; list?: string }> = {
  'Swift Transportation': { src: require('../../assets/carriers/swift.png'), w: 86, h: 28, short: 'Swift Transportation' },
  'Schneider National': { src: require('../../assets/carriers/schneider.png'), w: 110, h: 22, short: 'Schneider National', nudge: 2.2 },
  'J.B. Hunt Transport': { src: require('../../assets/carriers/jbhunt.png'), w: 97, h: 25, short: 'J.B. Hunt', nudge: 2.7 },
  'FedEx Freight': { src: require('../../assets/carriers/fedex-freight.png'), w: 74, h: 32, short: 'FedEx Freight', nudge: 3.5 },
  'Werner Enterprises': { src: require('../../assets/carriers/werner.png'), w: 84, h: 29, short: 'Werner Enterprises' },
  'Prime Inc.': { src: require('../../assets/carriers/prime.png'), w: 88, h: 27, short: 'Prime Inc.' },
  // Every other company in the list (Edward, 2 Dec), each trimmed to its ink with any tagline line
  // under the mark dropped (unreadable at row size). Sources: each company's Wikipedia infobox
  // logo, or its own site where Wikipedia had none or wouldn't serve it (Covenant, Crete,
  // Hirschbach, Maverick, Estes, XPO, R+L, Averitt, Pitt Ohio, CRST), Saia from companieslogo.com.
  // w and h follow the six above: about 2400pt² each, at most 32 tall and 112 wide. `plate: 'dark'`: the company only shows this mark light (white
  // Maverick, yellow Estes, silver R+L), so it sits on a dark plate as on their own sites.
  'Knight Transportation': { src: require('../../assets/carriers/knight-transportation.png'), w: 89.8, h: 26.7, short: 'Knight Transportation' },
  'Heartland Express': { src: require('../../assets/carriers/heartland-express.png'), w: 62.2, h: 32.0, short: 'Heartland Express' },
  'Covenant Logistics': { src: require('../../assets/carriers/covenant-logistics.png'), w: 102.0, h: 23.5, short: 'Covenant Logistics', nudge: 1.4 },
  'Marten Transport': { src: require('../../assets/carriers/marten-transport.png'), w: 92.0, h: 26.1, short: 'Marten Transport' },
  'CRST': { src: require('../../assets/carriers/crst.png'), w: 106.6, h: 22.5, short: 'CRST' },
  'Crete Carrier': { src: require('../../assets/carriers/crete-carrier.png'), w: 77.3, h: 31.0, short: 'Crete Carrier', nudge: 2.0 },
  'Roehl Transport': { src: require('../../assets/carriers/roehl-transport.png'), w: 100.8, h: 23.8, short: 'Roehl Transport' },
  'Hirschbach Motor Lines': { src: require('../../assets/carriers/hirschbach-motor-lines.png'), w: 82.8, h: 29.0, short: 'Hirschbach Motor Lines' },
  'Maverick Transportation': { src: require('../../assets/carriers/maverick-transportation.png'), w: 94.9, h: 25.3, short: 'Maverick Transportation', plate: 'dark', list: 'Maverick' },
  'Old Dominion Freight Line': { src: require('../../assets/carriers/old-dominion-freight-line.png'), w: 32.0, h: 32.0, short: 'Old Dominion Freight Line' },
  'Estes Express Lines': { src: require('../../assets/carriers/estes-express-lines.png'), w: 95.4, h: 25.2, short: 'Estes Express Lines', plate: 'dark' },
  'Saia': { src: require('../../assets/carriers/saia.png'), w: 76.7, h: 31.3, short: 'Saia' },
  'XPO': { src: require('../../assets/carriers/xpo.png'), w: 81.5, h: 29.4, short: 'XPO' },
  'ABF Freight': { src: require('../../assets/carriers/abf-freight.png'), w: 76.1, h: 31.5, short: 'ABF Freight', nudge: 1.5 },
  'R+L Carriers': { src: require('../../assets/carriers/r-l-carriers.png'), w: 106.6, h: 22.5, short: 'R+L Carriers', plate: 'dark' },
  'TForce Freight': { src: require('../../assets/carriers/tforce-freight.png'), w: 84.2, h: 28.5, short: 'TForce Freight' },
  'Southeastern Freight Lines': { src: require('../../assets/carriers/southeastern-freight-lines.png'), w: 85.9, h: 27.9, short: 'Southeastern Freight Lines', nudge: 2.5, list: 'Southeastern Freight' },
  'Averitt Express': { src: require('../../assets/carriers/averitt-express.png'), w: 111.8, h: 21.5, short: 'Averitt Express' },
  'Pitt Ohio': { src: require('../../assets/carriers/pitt-ohio.png'), w: 108.4, h: 22.1, short: 'Pitt Ohio' },
  'Penske Logistics': { src: require('../../assets/carriers/penske-logistics.png'), w: 80.3, h: 29.9, short: 'Penske Logistics' },
  'Ryder': { src: require('../../assets/carriers/ryder.png'), w: 93.4, h: 25.7, short: 'Ryder', nudge: 2.1 },
  'Sysco': { src: require('../../assets/carriers/sysco.png'), w: 78.8, h: 30.4, short: 'Sysco', nudge: 1.5 },
  'US Foods': { src: require('../../assets/carriers/us-foods.png'), w: 34.5, h: 32.0, short: 'US Foods' },
  'Giant Eagle': { src: require('../../assets/carriers/giant-eagle.png'), w: 33.2, h: 32.0, short: 'Giant Eagle' },
};
