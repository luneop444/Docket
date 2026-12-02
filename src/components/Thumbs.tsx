/**
 * Thumbnail art for lists and choices, after Uber's ride list (Luna, 1 Dec): every row in a
 * family shows the same object drawn the same way, and only one cue changes (Uber's sparkles,
 * leaf, dog). The row is read from the picture first and the words second.
 *
 * Families: a claim sheet (stage badge), a truck (how stops are noticed, who you drive for),
 * a phone (how a load comes in) and a pay dial (how a company pays for waiting).
 *
 * Decorative: the row beside the art carries the words, so the art is hidden from screen readers.
 */
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import type { Stage } from '../logic/claims';
import type { Policy } from '../logic/policies';
import { art, color } from '../theme/tokens';
import { CheckIcon, DocIcon, EyeSlashIcon, HandTapIcon, HourglassIcon, KeyboardIcon, LocationIcon, MailIcon, MinusIcon, PersonIcon, ShareIcon, ShieldIcon } from './Icons';

const HIDDEN =
  Platform.OS === 'web'
    ? ({ 'aria-hidden': true } as const)
    : ({ accessible: false, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const);

/** The one cue's colour: red needs you, lime is money in, grey is waiting on someone else. */
export type CueTone = 'flag' | 'lime' | 'wait' | 'light';

const CUE_BG: Record<CueTone, string> = { flag: color.flag, lime: color.signal, wait: art.wait, light: art.bodyHi };
const CUE_FG: Record<CueTone, string> = { flag: color.onFlag, lime: color.onSignal, wait: color.onSignal, light: color.onSignal };

/** A small round cue on the art. `ring` is the surface the art sits on, so the badge cuts out of the object. */
function Cue({ tone, ring, at, children }: { tone: CueTone; ring: string; at: StyleProp<ViewStyle>; children: (c: string) => ReactNode }) {
  return <View style={[styles.cue, { backgroundColor: CUE_BG[tone], borderColor: ring }, at]}>{children(CUE_FG[tone])}</View>;
}

type ArtProps = { size?: number; ring?: string };

/* ---------- claim sheet: one sheet, the stage as a badge ---------- */

/** A claim's stage, plus 'sent': the step in its history where the claim went out. */
export type CueStage = Stage | 'sent';

const CLAIM_CUE: Record<CueStage, { tone: CueTone; icon: (c: string) => ReactNode }> = {
  sent: { tone: 'wait', icon: (c) => <ShareIcon c={c} size={12} /> },
  unsent: { tone: 'flag', icon: (c) => <ShareIcon c={c} size={12} /> },
  waiting: { tone: 'wait', icon: (c) => <HourglassIcon c={c} size={11} /> },
  short: { tone: 'flag', icon: (c) => <MinusIcon c={c} size={12} /> },
  asked: { tone: 'wait', icon: (c) => <PersonIcon c={c} size={13} /> },
  askedShort: { tone: 'flag', icon: (c) => <MinusIcon c={c} size={12} /> },
  payroll: { tone: 'wait', icon: (c) => <MailIcon c={c} size={12} /> },
  paid: { tone: 'lime', icon: (c) => <CheckIcon c={c} size={11} /> },
};

/** The claim cue alone, for the claim's history (same badge as the list, so the two read as one). */
export function ClaimCue({ stage, ring = color.canvas }: { stage: CueStage; ring?: string }) {
  const k = CLAIM_CUE[stage];
  return (
    <View {...HIDDEN} style={[styles.cue, styles.cueInline, { backgroundColor: CUE_BG[k.tone], borderColor: ring }]}>
      {k.icon(CUE_FG[k.tone])}
    </View>
  );
}

export function ClaimArt({ stage, size = 48, ring = color.slab }: ArtProps & { stage: Stage }) {
  const k = CLAIM_CUE[stage];
  return (
    <Tile size={size} icon={(c, z) => <DocIcon c={c} size={z} />}>
      <Cue tone={k.tone} ring={ring} at={styles.cueBottom}>{k.icon}</Cue>
    </Tile>
  );
}

/* ---------- how Docket notices stops, and who you drive for: one symbol each, no badge ---------- */

export type TruckCue = 'ping' | 'tap' | 'own' | 'hidden';

const TRUCK_ICON: Record<TruckCue, (c: string, z: number) => ReactNode> = {
  ping: (c, z) => <LocationIcon c={c} size={z} filled />,
  tap: (c, z) => <HandTapIcon c={c} size={z} />,
  own: (c, z) => <PersonIcon c={c} size={z} />,
  hidden: (c, z) => <EyeSlashIcon c={c} size={z} />,
};

// `ring` is kept so callers don't change; a tile with no badge doesn't need it.
export function TruckArt({ cue, size = 48 }: ArtProps & { cue: TruckCue }) {
  return <Tile size={size} icon={TRUCK_ICON[cue]} />;
}

/* ---------- how a load comes in: share the rate con, or type it ---------- */

export function PhoneArt({ screen, size = 48 }: ArtProps & { screen: 'doc' | 'keys' }) {
  return <Tile size={size} icon={(c, z) => (screen === 'doc' ? <ShareIcon c={c} size={z} /> : <KeyboardIcon c={c} size={z} />)} />;
}

/**
 * Figma "v9 · icons, cleaned" (Luna, 2 Dec): one Apple SF Symbol, white, centred in a flat
 * graphite tile. No shading or little 3D props; state, where it matters, is a badge on the tile.
 */
function Tile({ size, icon, children }: { size: number; icon: (c: string, z: number) => ReactNode; children?: ReactNode }) {
  return (
    // The badge sits on an outer, unrounded layer: on the web the squircle pass clips anything
    // inside a rounded shape, which cut the badge in half.
    <View {...HIDDEN} style={{ width: size, height: size }}>
      <View style={[styles.tile, { width: size, height: size, borderRadius: Math.round(size * 0.29) }]}>
        {icon(color.ink, Math.round(size * 0.46))}
      </View>
      {children}
    </View>
  );
}

export type DialKind = 'every' | 'after' | 'unknown';

export function dialOf(p: Pick<Policy, 'kind' | 'freeMin'>): DialKind {
  if (p.kind === 'none' || p.kind === 'listed') return 'unknown';
  if (p.kind === 'hourly' || p.freeMin === 0) return 'every';
  return 'after';
}

/** A point on the dial, clockwise from 12. */
const at = (f: number, r: number) => {
  const a = f * 2 * Math.PI - Math.PI / 2;
  return `${(28 + r * Math.cos(a)).toFixed(2)} ${(27 + r * Math.sin(a)).toFixed(2)}`;
};

export function PayDial({ kind, guaranteed, size = 56, ring = color.slab }: ArtProps & { kind: DialKind; guaranteed?: boolean }) {
  const R = 17;
  return (
    <View {...HIDDEN} style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 56 56">
        <Circle cx={28} cy={27} r={R} stroke={art.dialOff} strokeWidth={5} fill="none" strokeDasharray={kind === 'unknown' ? '2.5 4' : undefined} />
        {kind === 'every' ? <Circle cx={28} cy={27} r={R} stroke={color.signal} strokeWidth={5} fill="none" /> : null}
        {kind === 'after' ? (
          <Path d={`M${at(0.5, R)} A${R} ${R} 0 0 1 ${at(0.999, R)}`} stroke={color.signal} strokeWidth={5} strokeLinecap="round" fill="none" />
        ) : null}
        <Path d="M28 27V17.5M28 27H35" stroke={kind === 'unknown' ? art.wait : art.bodyHi} strokeWidth={2.4} strokeLinecap="round" />
        <Circle cx={28} cy={27} r={2.2} fill={kind === 'unknown' ? art.wait : art.bodyHi} />
      </Svg>
      {guaranteed ? (
        <Cue tone="lime" ring={ring} at={styles.cueBottom}>{(c) => <ShieldIcon c={c} size={12} />}</Cue>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // The badge: 20 across, cut out of the tile by a ring the colour of the surface behind it.
  cue: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cueInline: { position: 'relative', width: 22, height: 22, borderRadius: 11, borderWidth: 0 },
  cueBottom: { right: -5, bottom: -5 },
  tile: { alignItems: 'center', justifyContent: 'center', backgroundColor: color.slab2, borderCurve: 'continuous' },
  cueTop: { right: 0, top: 4 },
});
