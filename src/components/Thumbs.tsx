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
import { Platform, StyleSheet, View } from 'react-native';
import type { Stage } from '../logic/claims';
import { art, color } from '../theme/tokens';
import { CameraIcon, CheckIcon, EyeSlashIcon, HandTapIcon, HourglassIcon, KeyboardIcon, LocationIcon, MailIcon, MinusIcon, PersonIcon, ShareIcon } from './Icons';

const HIDDEN =
  Platform.OS === 'web'
    ? ({ 'aria-hidden': true } as const)
    : ({ accessible: false, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const);

/** The one cue's colour: red needs you, lime is money in, grey is waiting on someone else. */
export type CueTone = 'flag' | 'lime' | 'wait' | 'light';

const CUE_BG: Record<CueTone, string> = { flag: color.flag, lime: color.signal, wait: art.wait, light: art.bodyHi };
const CUE_FG: Record<CueTone, string> = { flag: color.onFlag, lime: color.onSignal, wait: color.onSignal, light: color.onSignal };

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

/**
 * The stage is the tile itself (Edward, 7 Dec: the sheet on every row said nothing; only the badge
 * changed). The stage's symbol, large, on a tile tinted by what it means: red needs you, lime is
 * paid, graphite is waiting on someone else. The words beside it still say it.
 */
export function ClaimArt({ stage, size = 48 }: ArtProps & { stage: Stage }) {
  const k = CLAIM_CUE[stage];
  const z = Math.round(size * 0.46);
  return (
    <View {...HIDDEN} style={[styles.tile, { width: size, height: size, borderRadius: Math.round(size * 0.29), backgroundColor: STAGE_TILE[k.tone] }]}>
      {STAGE_ICON[stage](STAGE_INK[k.tone], z)}
    </View>
  );
}

// Solid, as iOS draws a symbol on a tile (Settings, Wallet): a see-through tint over the graphite
// row mixed to a muddy brown and olive (Edward, 7 Dec: "feels low fi"). Only what needs you is a
// solid colour; a paid claim is done, so its tick is lime on graphite, and a long paid history
// doesn't become a column of lime blocks louder than the one claim to send.
const STAGE_TILE: Record<CueTone, string> = { flag: color.flag, lime: color.slab2, wait: color.slab2, light: color.slab2 };
const STAGE_INK: Record<CueTone, string> = { flag: color.onFlag, lime: color.signal, wait: color.ink, light: color.ink };
// Every symbol at medium, the weight share, envelope and camera already had (Edward, 7 Dec): mixed
// bold, medium and regular read as tiles from different sets.
const STAGE_ICON: Record<Stage, (c: string, z: number) => ReactNode> = {
  unsent: (c, z) => <ShareIcon c={c} size={z} />,
  waiting: (c, z) => <HourglassIcon c={c} size={z} w="medium" />,
  short: (c, z) => <MinusIcon c={c} size={z} w="medium" />,
  asked: (c, z) => <PersonIcon c={c} size={z} w="medium" />,
  askedShort: (c, z) => <MinusIcon c={c} size={z} w="medium" />,
  payroll: (c, z) => <MailIcon c={c} size={z} />,
  paid: (c, z) => <CheckIcon c={c} size={z} w="medium" />,
};

/* ---------- how Docket notices stops, and who you drive for: one symbol each, no badge ---------- */

/** Settlement day: the scan to do, red like every row that needs you, drawn as the claim tiles. */
export function SettleArt({ size = 48 }: ArtProps) {
  return (
    <View {...HIDDEN} style={[styles.tile, { width: size, height: size, borderRadius: Math.round(size * 0.29), backgroundColor: color.flag }]}>
      <CameraIcon c={color.onFlag} size={Math.round(size * 0.46)} />
    </View>
  );
}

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
