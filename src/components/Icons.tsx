import { Platform } from 'react-native';
/**
 * Every icon is an SF Symbol. On iPhone, expo-symbols draws Apple's real symbol;
 * off iPhone (this web prototype of the iOS app) the same symbol is drawn from its
 * outline in sfGlyphs.ts, at the same weight. The status bar pieces are not icons.
 */
import { SymbolView, type SFSymbol, type SymbolWeight } from 'expo-symbols';
import Svg, { Path, Rect } from 'react-native-svg';
import { color } from '../theme/tokens';
import { SF_GLYPHS } from './sfGlyphs';

/**
 * Every icon here is decorative: the button or row it sits in carries the
 * words. Hide it from VoiceOver/TalkBack (and from the web accessibility tree,
 * where an unlabeled <svg> is read as "image").
 */
export const HIDDEN =
  Platform.OS === 'web'
    ? // On the web the icon is a real <svg>: only aria-hidden is a valid attribute there. The
      // native props below reached the DOM as unknown attributes (React warned on every icon).
      ({ 'aria-hidden': true } as const)
    : ({
        accessible: false,
        accessibilityElementsHidden: true,
        importantForAccessibility: 'no-hide-descendants',
        'aria-hidden': true,
      } as const);

function sf(name: SFSymbol, weight: SymbolWeight, c: string, size: number, box?: number) {
  return (
    <SymbolView
      {...HIDDEN}
      name={name}
      weight={weight}
      tintColor={c}
      size={size}
      fallback={<Glyph name={name} weight={weight} c={c} size={size} box={box} />}
    />
  );
}

/**
 * The same symbol off iPhone: Apple's outline, fitted in a size × size box as SymbolView fits it.
 * `box`: a bigger box to draw it in, the symbol still `size` and centred. A 15 icon centred in a
 * 30 node starts at 7.5, and the browser snapped it half a pixel off the circle's centre (Edward,
 * 7 Dec); in a 16 box it starts at 7. (A scale transform instead shifted it up to 0.4pt, measured.)
 */
function Glyph({ name, weight, c, size, box = size }: { name: string; weight: string; c: string; size: number; box?: number }) {
  const g = SF_GLYPHS[`${name}@${weight}`];
  if (!g) return null;
  const [w, h, d] = g;
  const s = (Math.max(w, h) * box) / size;
  return (
    <Svg {...HIDDEN} width={box} height={box} viewBox={`${(w - s) / 2} ${(h - s) / 2} ${s} ${s}`}>
      <Path d={d} fill={c} />
    </Svg>
  );
}

/** `box`: off iPhone, the box the symbol is drawn in (see Glyph); on iPhone it's ignored. */
type P = { c?: string; size?: number; box?: number };
/** A weight other than the icon's usual one: the claim tiles draw every symbol at medium. */
type W = { w?: SymbolWeight };

/** Tab icons: `c` overrides the colour. `cut` is accepted for older callers and ignored. */
type TabP = { on: boolean; c?: string; cut?: string };

/** iOS status bar indicators (desktop frame only). */
export const SignalBars = () => (
  <Svg {...HIDDEN} width={18} height={12} viewBox="0 0 18 12">
    <Rect x={0} y={8} width={3} height={4} rx={1} fill={color.ink} />
    <Rect x={5} y={5.5} width={3} height={6.5} rx={1} fill={color.ink} />
    <Rect x={10} y={3} width={3} height={9} rx={1} fill={color.ink} />
    <Rect x={15} y={0} width={3} height={12} rx={1} fill={color.ink} />
  </Svg>
);

export const Battery = () => (
  <Svg {...HIDDEN} width={26} height={12} viewBox="0 0 26 12">
    <Rect x={0.5} y={0.5} width={22} height={11} rx={3.5} fill="none" stroke={color.ink} opacity={0.4} />
    <Rect x={2} y={2} width={17} height={8} rx={2} fill={color.ink} />
    <Rect x={24} y={4} width={1.6} height={4} rx={0.8} fill={color.ink} opacity={0.4} />
  </Svg>
);

/** The Lock Screen's quick actions, as iOS 26 draws them (semibold, matched to Edward's iPhone). */
export const FlashlightIcon = ({ c = '#FFFFFF', size = 28.6 }: P) => sf('flashlight.off.fill', 'semibold', c, size);
export const CameraFillIcon = ({ c = '#FFFFFF', size = 25 }: P) => sf('camera.fill', 'semibold', c, size);

export const PersonIcon = ({ c = color.ink, size = 24, w = 'regular' }: P & W) =>
  sf('person.crop.circle', w, c, size);

export const ChevronLeft = ({ c = color.ink, size = 22 }: P) =>
  sf('chevron.left', 'semibold', c, size);

export const ChevronRight = ({ c = color.sub, size = 18 }: P) =>
  sf('chevron.right', 'semibold', c, size);

/** chevron.down: Apple's own outline off iPhone too (flattened 7 Dec; it was chevron.right turned). */
export const ChevronDown = ({ c = color.ink, size = 11 }: P) =>
  sf('chevron.down', 'semibold', c, size);

export const PinIcon = ({ c = color.bg, size = 15, box }: P) =>
  sf('mappin', 'semibold', c, size, box);

export const ClockIcon = ({ c = color.bg, size = 15, box }: P) =>
  sf('clock', 'bold', c, size, box);

export const CheckIcon = ({ c = color.bg, size = 15, w = 'bold', box }: P & W) =>
  sf('checkmark', w, c, size, box);

export const HourglassIcon = ({ c = color.bg, size = 15, w = 'bold', box }: P & W) =>
  sf('hourglass', w, c, size, box);

export const DollarIcon = ({ c = color.ink, size = 15, box }: P) =>
  sf('dollarsign', 'bold', c, size, box);

export const TruckOutlineIcon = ({ c = color.ink, size = 20 }: P) =>
  sf('truck.box', 'regular', c, size);

export const TruckIcon = ({ c = color.ink, size = 15 }: P) =>
  sf('truck.box.fill', 'regular', c, size);

export const CameraIcon = ({ c = color.sub, size = 22 }: P) =>
  sf('camera', 'medium', c, size);

export const CloseIcon = ({ c = color.ink, size = 18 }: P) =>
  sf('xmark', 'medium', c, size);

export const DocIcon = ({ c = color.ink, size = 22, box }: P) =>
  sf('doc.text', 'medium', c, size, box);

export const MinusIcon = ({ c = color.ink, size = 18, w = 'bold' }: P & W) =>
  sf('minus', w, c, size);

export const PlusIcon = ({ c = color.ink, size = 18 }: P) =>
  sf('plus', 'bold', c, size);

export const SearchIcon = ({ c = color.sub, size = 20 }: P) =>
  sf('magnifyingglass', 'medium', c, size);

export const ShieldIcon = ({ c = color.ink, size = 20 }: P) =>
  sf('checkmark.shield', 'medium', c, size);

export const RepeatIcon = ({ c = color.ink, size = 24 }: P) =>
  sf('arrow.triangle.2.circlepath', 'medium', c, size);

export const ShuffleIcon = ({ c = color.ink, size = 24 }: P) =>
  sf('shuffle', 'medium', c, size);

export const CalendarPlusIcon = ({ c = color.ink, size = 24 }: P) =>
  sf('calendar.badge.plus', 'medium', c, size);

export const LocationIcon = ({ c = color.ink, size = 20, filled }: P & { filled?: boolean }) =>
  sf(filled ? 'location.fill' : 'location', 'medium', c, size);

export const IslandIcon = ({ c = color.ink, size = 20 }: P) =>
  sf('capsule', 'medium', c, size);

export const EyeSlashIcon = ({ c = color.ink, size = 20 }: P) =>
  sf('eye.slash', 'medium', c, size);

export const HandTapIcon = ({ c = color.ink, size = 22 }: P) =>
  sf('hand.tap', 'medium', c, size);

export const ShareIcon = ({ c = color.ink, size = 22 }: P) =>
  sf('square.and.arrow.up', 'medium', c, size);

/** SF Symbols' pencil: the Edit pills. */
export const PencilIcon = ({ c = color.ink, size = 13 }: P) =>
  sf('pencil', 'medium', c, size);

export const MailIcon = ({ c = color.ink, size = 22 }: P) =>
  sf('envelope', 'medium', c, size);

export const KeyboardIcon = ({ c = color.ink, size = 22 }: P) =>
  sf('keyboard', 'medium', c, size);

export const ChecklistIcon = ({ c = color.ink, size = 20 }: P) =>
  sf('checklist', 'medium', c, size);

export const TabTodayIcon =({ on, c, cut }: TabP) =>
  sf(on ? 'clock.fill' : 'clock', 'regular', c ?? color.ink, 24);

export const TabPaycheckIcon = ({ on, c, cut }: TabP) =>
  sf(on ? 'doc.text.fill' : 'doc.text', 'regular', c ?? color.ink, 24);

export const TabCompaniesIcon = ({ on, c, cut }: TabP) =>
  sf(on ? 'building.2.fill' : 'building.2', 'regular', c ?? color.ink, 24);

/** Any symbol by name, for the watch (its own sizes). The outline must be in sfGlyphs.ts. */
export const Sym = ({ name, w = 'medium', c = color.ink, size = 16 }: { name: SFSymbol; w?: SymbolWeight; c?: string; size?: number }) =>
  sf(name, w, c, size);
