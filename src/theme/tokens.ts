/**
 * Docket design tokens — mirrored from the Figma "Docket" local variables and
 * text styles (Design System section, node 140:2), light mode.
 *
 * This is the ONLY file allowed to contain raw color values. Everything else
 * imports from here.
 */
import { Platform } from 'react-native';
import type { TextStyle } from 'react-native';

/**
 * Docket is dark only (Luna, 30 Nov): every token below takes its dark value, whatever the
 * phone's setting (switch back by making isDark follow Appearance.getColorScheme()). The dark
 * surfaces are Claude's dark app, sampled pixel for pixel from Edward's screenshot (30 Nov):
 * page #151515, raised grey #2C2C2A (the message bubble), text field #191919, divider #343434.
 * The rest are the Figma "Docket" variables' Dark mode.
 */
export const isDark: boolean = true;
const pick = <T,>(light: T, dark: T): T => (isDark ? dark : light);

export const color = {
  bg: pick('#FFFFFF', '#262626'),
  /**
   * Figma color/canvas: the flat grey behind every screen, so glass cards lift off it.
   * Half the old cool tint (#E9ECF0, then neutral #E8E8E8): a hint of cool keeps the
   * lime reading warm beside it.
   */
  canvas: pick('#E8EAEC', '#151515'),
  /** Figma color/glass: white at 62%, the surface of every card. Dark: Claude's raised grey, solid. */
  glass: pick('rgba(255,255,255,0.62)', '#2C2C2A'),
  /** The same half cool tint as the canvas, at their own lightness (were #F2F4F6, #E5E8EC). */
  raise: pick('#F3F4F5', '#191919'),
  raise2: pick('#E7E8EA', '#343434'),
  /**
   * Ink: one soft near-black, #1C1C1C (the reference's), instead of pure black. Every grey
   * below is this ink faded, so they share its hue on any surface (canvas, glass, lime),
   * each at the opacity that keeps its old weight on white (was its own blue-grey hex).
   * Contrast on the darkest surface it sits on, canvas, in each note (#E8EAEC).
   */
  ink: pick('#1C1C1C', '#FFFFFF'),
  /** Dividers: 16% (was #D7DBE0, 1.39:1 on white; 1.38:1 now on every surface). */
  line: pick('rgba(28,28,28,0.16)', 'rgba(255,255,255,0.14)'),
  /** Secondary text: 70% (was #5C6168). 6.29:1 on white, 5.74:1 on canvas, 5.72:1 on lime. */
  sub: pick('rgba(28,28,28,0.70)', 'rgba(255,255,255,0.68)'),
  /**
   * Non-text only (icons, dividers, inactive bars): 58% (was #767B82). 4.23:1 on white,
   * 3.94:1 on canvas, below the 4.5:1 text minimum, so never text or placeholders: `sub`.
   */
  faint: pick('rgba(28,28,28,0.58)', 'rgba(255,255,255,0.55)'),
  signal: '#D4F54C',
  signalInk: '#1C1C1C',
  onSignal: '#1C1C1C',
  /**
   * Inactive onboarding progress segment, radio and choice rings, switch off: 53% (was
   * #82888F). Passes WCAG 1.4.11 (3:1) everywhere: 3.42:1 on canvas, 3.54:1 on glass.
   */
  track: pick('rgba(28,28,28,0.53)', 'rgba(255,255,255,0.45)'),
  /**
   * Bar segment for time inside free time: 51% (was #858C93). 3.24:1 on canvas, 3.32:1 on
   * raise, 3.41:1 on white (WCAG 1.4.11).
   */
  free: pick('rgba(28,28,28,0.51)', 'rgba(255,255,255,0.45)'),
  /** Bar segment for paid detention time. */
  detention: pick('#1C1C1C', '#FFFFFF'),
  flag: pick('#C9311F', '#FF6B5E'),
  flagBg: pick('#FDECEA', 'rgba(255,107,94,0.16)'),
  /** Red text on flagBg: lighter than flag so it keeps 4.5:1 (WCAG 1.4.3) on the fill over a card
   * (5.0:1) and over raise2 (4.5:1). Flag on flagBg was 3.96:1 on a card. */
  flagInk: pick('#A8261A', '#FF8F85'),
  /** Text on a flag-red fill (the tab badge): white on the deep red, ink on the dark mode's lighter red. */
  onFlag: pick('#FFFFFF', '#1C1C1C'),
  /** The glass's tint: Figma color/glass (Edward, 6 Dec: dark was 39 grey at 80%, so the glass read flat). Dark at 70%, not Figma's 62%: at 62% a white logo under the tab bar left its white labels at 4.2:1, under WCAG's 4.5:1; 70% keeps them at 5.3:1. */
  bar: pick('rgba(255,255,255,0.62)', 'rgba(44,44,42,0.7)'),
  pill: pick('rgba(215,216,218,0.5)', 'rgba(255,255,255,0.12)'),
  /**
   * The selected tab's icon. Lime only on the dark bar (13:1 there); on the light bar lime is
   * 1.04:1, so it stays ink.
   */
  tabOn: pick('#1C1C1C', '#D4F54C'),
  /** Behind a carrier logo: none in light; white in dark, where most logos (FedEx purple) vanish on black. */
  logoPlate: pick('transparent', '#FFFFFF'),
  /** Behind a logo the company only shows light (white Maverick, yellow Estes, silver R+L). */
  logoPlateDark: pick('#1C1C1C', '#111111'),
  /**
   * Figma "v8 · Docket dark" (Luna, 30 Nov). slab: the graphite pill behind a row you can open;
   * slab2: the round go button on it. On Edward's palette (30 Nov) the rows take his raised grey
   * #2C2C2A, so they still lift off the #151515 page. Text on slab: ink 14:1, sub 5.8:1.
   */
  slab: pick('#FFFFFF', '#2C2C2A'),
  slab2: pick('#E7E8EA', '#3A3A38'),
  /** The one light tile a screen leads with (your company), and its text: 16.8:1 and 6:1. */
  tile: pick('#1C1C1C', '#F2F2EF'),
  onTile: pick('#FFFFFF', '#111111'),
  onTileSub: pick('rgba(255,255,255,0.72)', '#5B5B5F'),
  /** The dimmer unit in a big figure ($139.00, $30/hr). Large text only: 3.9:1 on the canvas. */
  unit: pick('rgba(28,28,28,0.55)', '#77777C'),
  /** Dark fade over a photo so white text on it stays above 4.5:1. */
  photoFade: 'rgba(0,0,0,0.85)',
  photoClear: 'rgba(0,0,0,0)',
};

export type ColorToken = keyof typeof color;

/**
 * Thumbnail art (Uber's ride list, 1 Dec): one base object per family (a claim sheet, a truck,
 * a phone, a pay dial) drawn the same way in every row, so the one cue that changes is what you
 * read. Light objects on dark surfaces, like Uber's white cars.
 */
export const art = {
  /** Paper, truck and phone bodies: lit top, shaded bottom. */
  bodyHi: pick('#FFFFFF', '#F2F2EE'),
  bodyLo: pick('#E1E3E6', '#C9C9C3'),
  /** Printed lines on paper, and trim. */
  print: pick('#B9BDC2', '#9C9C96'),
  /** Windows, screens and tyres. */
  dark: pick('#2A2D31', '#1B1B1A'),
  darkHi: pick('#4A4F55', '#3B3B39'),
  /** Soft shadow under each object. */
  shadow: pick('rgba(0,0,0,0.14)', 'rgba(0,0,0,0.55)'),
  /** A cue that's waiting on someone else: neither red nor lime. */
  wait: pick('#8A8F96', '#8E8E89'),
};

/**
 * The same Figma "Docket" variables in Dark mode. Only used on surfaces that
 * mirror the Dynamic Island (the black Live card), so app and island match.
 */
export const colorDark = {
  bg: '#000000',
  ink: '#FFFFFF',
  sub: '#9B9B9F',
  line: '#2B2B2B',
  /** Darkened from #4A545B (2.71:1) to 4.16:1 on black, 4.07:1 against lime. */
  free: '#66707A',
  detention: '#D4F54C',
  signal: '#D4F54C',
  signalInk: '#D4F54C',
} as const;

/**
 * Lime edge light, dark mode only (Figma "v10 · cards restyled", V1; the Total Exposure
 * reference): a near-black card with a fine top highlight and lime light along its lower edges.
 * On the timeline card at the dock (from "Free time ends" down: the pay part of the stop) and
 * on "Your company" (the card every company below is compared with). Light mode keeps the glass
 * card: lime light round a white card washes out.
 */
export const paidGlow = isDark
  ? {
      card: { backgroundColor: '#1C1C1C', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.14), inset 0 0 0 1px rgba(255,255,255,0.08)' },
      edge: 'inset 0 0 60px rgba(212,245,76,1), inset 0 0 4px rgba(212,245,76,0.9)',
      edgeSmall: 'inset 0 0 40px rgba(212,245,76,1), inset 0 0 4px rgba(212,245,76,0.9)',
      fill: 'rgba(212,245,76,0.22)',
      /** The glow's own light, as in Edward's reference (1 Dec): a soft rim on every edge (~20px),
       * and a fill rising from the bottom. */
      rim: 'inset 0 0 20px rgba(212,245,76,0.22), inset 0 0 2px rgba(212,245,76,0.4)',
      rgb: '212,245,76',
      /** The light's white-hot part, from Edward's reference (4 Dec, the "24 mm/s" card): the glow
       * itself turns whiter towards the bottom, a soft white glow inside the lime one, not a line
       * (a 1px line read as a stroke, 5 Dec). Ramped in from the middle of the light (EdgeLight). */
      hot: 'inset 0 0 34px rgba(246,255,214,0.6), inset 0 0 12px rgba(252,255,240,0.45)',
    }
  : null;

/**
 * The same edge light in the flag red (#FF6B5E), for every flagged card in dark mode: claims that
 * need you, a short settlement, a stop that needs a fix (Edward, 1 Dec). It replaces the red ring
 * there, as the lime light has no ring. Light mode keeps the ring: red light round a white card
 * washes out like the lime does.
 */
export const flagGlow = isDark
  ? {
      card: paidGlow!.card,
      edge: 'inset 0 0 60px rgba(255,107,94,1), inset 0 0 4px rgba(255,107,94,0.9)',
      edgeSmall: 'inset 0 0 40px rgba(255,107,94,1), inset 0 0 4px rgba(255,107,94,0.9)',
      fill: 'rgba(255,107,94,0.22)',
      rim: 'inset 0 0 20px rgba(255,107,94,0.22), inset 0 0 2px rgba(255,107,94,0.4)',
      rgb: '255,107,94',
      /** The white-hot part, as on the lime light. */
      hot: 'inset 0 0 34px rgba(255,214,208,0.6), inset 0 0 12px rgba(255,242,240,0.45)',
    }
  : null;

/**
 * Prototype-only colors. Not Figma variables: they come from the v1 Netlify
 * prototype (device frame, "Faked" tags, simulated iOS chrome).
 */
export const protoColor = {
  /** Page behind the phone on desktop. */
  desk: '#E9ECEF',
  bezel: '#111111',
  bezelEdge: '#333333',
  asideInk: '#3A3F45',
  /** Dashed border around "Prototype controls". */
  dashed: '#7A8087',
  /** Yellow "Faked" / "Sample data" tag. */
  fakeBg: '#F6F9D6',
  fakeInk: '#6B5A00',
  scrim: 'rgba(0,0,0,0.32)',
  toast: '#111111',
  /** "Fix" on the black Undo toast (hard-coded in Figma E1). */
  toastAction: '#BFC4CC',
  shadow: 'rgba(26,31,41,0.06)',
  frameShadow: 'rgba(0,0,0,0.25)',
  moneyGlow: 'rgba(212,245,77,0.55)',
  /** Dynamic Island is always black; these are its secondary text and empty bar. */
  island: '#000000',
  islandSub: '#AAAAAA',
  /** Empty island bar segment. Lightened from #3A3A3A (1.85:1) to 3.66:1 on black. */
  islandOff: '#666666',
  /** Darkened from #9AA8BF (2.41:1 under white text) to 4.5:1. */
  lockTop: '#6B7790',
  lockBottom: '#4C5568',
  knobShadow: 'rgba(0,0,0,0.25)',
} as const;

/**
 * Corner radii for boxes: cards, sheets, fields, options. Buttons aren't here: every button is
 * a capsule (radius half its height), the shape iOS 26 gives its controls.
 */
export const radius = {
  card: 24,
  control: 16,
  chip: 14,
  option: 20,
  sheet: 24,
} as const;

/**
 * Figma effect style "Glass", the one glass for every card and the tab bar: a 0.5 black 10%
 * edge outside, a soft lift (0 6 20 at 8%), a bright top rim (white 90%, 1 down) and a light
 * edge all round (white 45%, 1 spread). Spread onto any surface that was `raise`.
 * Figma's liquid-glass refraction is left out: over the flat canvas there is nothing behind a
 * card for it to bend.
 */
export const glassEdge = pick('0 0 0 0.5px rgba(0,0,0,0.10)', '0 0 0 0.5px rgba(255,255,255,0.08)');
/**
 * Depth: the lift and a faint shade on the lower inner rim under the bright top one. Deepened on
 * 20 Nov (0 10 28 at 11%, shade 6%), then eased back halfway on 21 Nov.
 */
export const glassLift = pick('0 8px 24px rgba(0,0,0,0.095)', '0 8px 24px rgba(0,0,0,0.4)');
export const glassRim = pick(
  'inset 0 1px 0 rgba(255,255,255,0.95), inset 0 -1px 0 rgba(0,0,0,0.04), inset 0 0 0 1px rgba(255,255,255,0.45)',
  'inset 0 1px 0 rgba(255,255,255,0.10), inset 0 0 0 1px rgba(255,255,255,0.05)',
);
export const glass = {
  backgroundColor: color.glass,
  boxShadow: `${glassEdge}, ${glassLift}, ${glassRim}`,
} as const;
/**
 * Dense glass: the same glass (edge, lift, rims, the bar's 1px frost) with only the tint raised,
 * for glass over a photo or anything dark and busy. Not frosted: frost isn't in the system. 62% white over the blurred cab photo gives red text about
 * 2.7:1; 82% brings it to about 4.6:1 and the grey text to about 6:1. Figma: effect style
 * "Glass / Dense", variable color/glass-dense.
 */
export const glassDense = {
  backgroundColor: 'rgba(255,255,255,0.82)',
  boxShadow: `${glassEdge}, ${glassLift}, ${glassRim}`,
  ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(1px)', WebkitBackdropFilter: 'blur(1px)' } as object) : null),
} as const;

/**
 * A content card: the flat slab, no edge, lift or rim (Edward, 3 Dec). Glass is kept for the
 * floating controls layer (tab bar, sheets, search pill, header buttons, A–Z bubble), as in
 * Apple's Liquid Glass guidance, so content and the controls over it read as two layers.
 */
export const flat = { backgroundColor: color.slab } as const;
/** A flat card with its own ring (flagged red, selected black). */
export const flatRing = (c: string, w = 1.5) => ({ boxShadow: `inset 0 0 0 ${w}px ${c}` });

/** A glass card with its own ring (flagged red, selected black): Figma drops the thin edge and keeps the lift. */
export const glassRing = (c: string, w = 1.5) => ({ boxShadow: `${glassLift}, inset 0 0 0 ${w}px ${c}` });

/** Font family names registered with expo-font in the root layout. */
export const fontFamily = {
  regular: 'GoogleSansFlex-Regular',
  medium: 'GoogleSansFlex-Medium',
  semibold: 'GoogleSansFlex-SemiBold',
} as const;

export const fontAssets = {
  [fontFamily.regular]: require('../../assets/fonts/GoogleSansFlex-Regular.ttf'),
  [fontFamily.medium]: require('../../assets/fonts/GoogleSansFlex-Medium.ttf'),
  [fontFamily.semibold]: require('../../assets/fonts/GoogleSansFlex-SemiBold.ttf'),
};

/**
 * Figma stores line height as a multiplier and letter spacing as a percent of
 * font size. React Native wants both in px, so convert here.
 */
function style(
  family: keyof typeof fontFamily,
  size: number,
  lineHeight: number,
  letterSpacingPct: number,
): TextStyle {
  return {
    fontFamily: fontFamily[family],
    fontSize: size,
    lineHeight: Math.round(size * lineHeight * 100) / 100,
    letterSpacing: Math.round(size * letterSpacingPct) / 100,
  };
}

/**
 * Google Sans Flex's own line: 1932 up and 572 down of 2000 units (hhea = typo, line gap 0).
 * Digits rise 0.74em above the baseline and "$" 0.80em.
 */
const FONT_ASCENT = 1932 / 2000;
const FONT_DESCENT = 572 / 2000;
const NATURAL_LINE = FONT_ASCENT + FONT_DESCENT;

/**
 * A one-line figure (the big wait, money, counts) set tighter than the font's own line.
 * The web centres a short line on the glyphs and lets them spill out of it. iOS sits the
 * baseline at the bottom of the short line and clips each text to its box, so tall glyphs lost
 * their tops ("3h 59m" and "$29.75" on the phone). On iOS, then, use the font's own line, which
 * never clips, and pull it in with equal negative margins: the box keeps the design's height
 * and the baseline lands where the web puts it. Only for single-line figures: on wrapped text
 * this would open the line spacing.
 */
function figure(
  family: keyof typeof fontFamily,
  size: number,
  lineHeight: number,
  letterSpacingPct: number,
): TextStyle {
  const base = style(family, size, lineHeight, letterSpacingPct);
  if (Platform.OS !== 'ios' || lineHeight >= NATURAL_LINE) return base;
  const { lineHeight: _tight, ...rest } = base;
  const pull = Math.round(((NATURAL_LINE - lineHeight) * size * 100) / 2) / 100;
  return { ...rest, marginTop: -pull, marginBottom: -pull };
}

export const type = {
  displayTimer: figure('medium', 84, 0.92, -4.5),
  // Welcome only. 1.12 and -1.5%: at 1.05 and -2.5% the three lines nearly touched and read squeezed (Edward, 2 Dec).
  h1: style('medium', 34, 1.12, -1.5),
  h2: style('medium', 24, 1.12, -1.8),
  numberL: figure('medium', 48, 1, -3),
  numberM: figure('medium', 32, 1, -3),
  numberS: figure('medium', 20, 1.1, -2),
  bodyStrong: style('semibold', 17, 1.3, -0.5),
  body: style('regular', 16, 1.4, 0),
  bodySmall: style('regular', 14, 1.4, 0),
  bodyTiny: style('regular', 13, 1.4, 0),
  labelButton: style('semibold', 17, 1.2, 0),
  labelSmall: style('semibold', 15, 1.2, 0),
  labelTab: style('medium', 12, 1.2, 0),
  labelPill: style('medium', 13, 1.2, 0),
  labelControl: style('medium', 15, 1.2, 0),
} as const;

export type TypeToken = keyof typeof type;

/** iPhone frame the Figma screens are drawn at. */
export const device = { width: 393, height: 852 } as const;
