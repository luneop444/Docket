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
import { useId, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Ellipse, LinearGradient as SvgGradient, Path, Rect, Stop } from 'react-native-svg';
import type { Stage } from '../logic/claims';
import type { Policy } from '../logic/policies';
import { art, color } from '../theme/tokens';
import { CheckIcon, EyeSlashIcon, HandTapIcon, HourglassIcon, LocationIcon, MailIcon, MinusIcon, PersonIcon, ShareIcon, ShieldIcon } from './Icons';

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

/** The lit-top, shaded-bottom fill every object shares. */
function Body({ id }: { id: string }) {
  return (
    <Defs>
      <SvgGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor={art.bodyHi} />
        <Stop offset="1" stopColor={art.bodyLo} />
      </SvgGradient>
    </Defs>
  );
}

const useGradId = () => `g${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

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

export function ClaimArt({ stage, size = 56, ring = color.slab }: ArtProps & { stage: Stage }) {
  const id = useGradId();
  const k = CLAIM_CUE[stage];
  return (
    <View {...HIDDEN} style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 56 56">
        <Body id={id} />
        <Ellipse cx={26} cy={48} rx={14} ry={3} fill={art.shadow} />
        <Rect x={12} y={6} width={28} height={39} rx={4} fill={`url(#${id})`} />
        <Rect x={16} y={11} width={11} height={3.5} rx={1.75} fill={art.dark} />
        <Rect x={16} y={19} width={20} height={2.2} rx={1.1} fill={art.print} />
        <Rect x={16} y={24} width={15} height={2.2} rx={1.1} fill={art.print} />
        <Rect x={16} y={29} width={18} height={2.2} rx={1.1} fill={art.print} />
        {/* The amount line: lime once it's paid. */}
        <Rect x={16} y={35} width={10} height={4.5} rx={2.25} fill={stage === 'paid' ? color.signal : art.darkHi} />
      </Svg>
      <Cue tone={k.tone} ring={ring} at={styles.cueBottom}>{k.icon}</Cue>
    </View>
  );
}

/* ---------- truck: how Docket notices stops, and who you drive for ---------- */

export type TruckCue = 'ping' | 'tap' | 'own' | 'hidden';

const TRUCK_CUE: Record<TruckCue, { tone: CueTone; icon: (c: string) => ReactNode }> = {
  ping: { tone: 'lime', icon: (c) => <LocationIcon c={c} size={11} filled /> },
  tap: { tone: 'light', icon: (c) => <HandTapIcon c={c} size={13} /> },
  own: { tone: 'light', icon: (c) => <PersonIcon c={c} size={13} /> },
  hidden: { tone: 'light', icon: (c) => <EyeSlashIcon c={c} size={12} /> },
};

export function TruckArt({ cue, size = 56, ring = color.slab }: ArtProps & { cue: TruckCue }) {
  const id = useGradId();
  const k = TRUCK_CUE[cue];
  return (
    <View {...HIDDEN} style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 56 56">
        <Body id={id} />
        <Ellipse cx={28} cy={44} rx={25} ry={3} fill={art.shadow} />
        <Rect x={2} y={18} width={34} height={21} rx={3} fill={`url(#${id})`} />
        <Rect x={2} y={34} width={34} height={1.6} fill={art.print} />
        <Path d="M37.5 24H45.6C46.6 24 47.5 24.5 48.1 25.3L52.4 31.2C52.8 31.7 53 32.4 53 33.1V39H37.5Z" fill={`url(#${id})`} />
        <Path d="M41 26.6H45.2L48.8 31.6H41Z" fill={art.dark} />
        {[9.5, 19, 46].map((x) => (
          <Circle key={x} cx={x} cy={40} r={4.3} fill={art.dark} />
        ))}
        {[9.5, 19, 46].map((x) => (
          <Circle key={`h${x}`} cx={x} cy={40} r={1.6} fill={art.darkHi} />
        ))}
      </Svg>
      <Cue tone={k.tone} ring={ring} at={styles.cueTop}>{k.icon}</Cue>
    </View>
  );
}

/* ---------- phone: how a load comes in. The plain way (typing) has no badge, like UberX ---------- */

export function PhoneArt({ screen, size = 56, ring = color.slab }: ArtProps & { screen: 'doc' | 'keys' }) {
  const id = useGradId();
  return (
    <View {...HIDDEN} style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 56 56">
        <Body id={id} />
        <Ellipse cx={28} cy={50.5} rx={12} ry={2.5} fill={art.shadow} />
        <Rect x={15} y={3} width={26} height={46} rx={6.5} fill={`url(#${id})`} />
        <Rect x={17.2} y={5.6} width={21.6} height={40.8} rx={4.6} fill={art.dark} />
        {screen === 'doc' ? (
          <>
            <Rect x={20.5} y={10} width={15} height={20} rx={1.6} fill={art.bodyHi} />
            <Rect x={22.5} y={13} width={6} height={2} rx={1} fill={art.dark} />
            <Rect x={22.5} y={17.5} width={11} height={1.4} rx={0.7} fill={art.print} />
            <Rect x={22.5} y={21} width={8} height={1.4} rx={0.7} fill={art.print} />
            <Rect x={22.5} y={24.5} width={10} height={1.4} rx={0.7} fill={art.print} />
          </>
        ) : (
          <>
            <Rect x={20} y={11} width={16} height={5} rx={2} fill={art.darkHi} />
            <Rect x={22} y={12.6} width={1.4} height={1.8} fill={color.signal} />
            {[0, 1, 2].map((r) =>
              [0, 1, 2, 3].map((c) => <Rect key={`${r}${c}`} x={19.6 + c * 4.4} y={30 + r * 4.6} width={3.4} height={3.4} rx={0.9} fill={art.darkHi} />),
            )}
          </>
        )}
      </Svg>
      {screen === 'doc' ? (
        <Cue tone="lime" ring={ring} at={styles.cueBottom}>{(c) => <ShareIcon c={c} size={12} />}</Cue>
      ) : null}
    </View>
  );
}

/* ---------- pay dial: how a company pays for waiting ---------- */

/** Three kinds, not exact hours: a full ring is paid every hour, half is paid after free time, dashed is nothing published. */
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
  cue: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cueInline: { position: 'relative', width: 22, height: 22, borderRadius: 11, borderWidth: 0 },
  cueBottom: { right: 3, bottom: 6 },
  cueTop: { right: 0, top: 4 },
});
