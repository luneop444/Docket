import { Children, createContext, isValidElement, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { color, flagGlow, paidGlow, type } from '../theme/tokens';
import { EdgeLight } from './EdgeLight';
import { RollText } from './RollText';
import { Swap } from './Swap';
import { CheckIcon, ChevronDown, ChevronRight, PencilIcon } from './Icons';
import { LiquidPane } from './LiquidPane';
import Svg, { Path as SvgPath } from 'react-native-svg';
import { SQUIRCLE_RATIO, squircleExtent } from '../logic/squircle';
import { tick } from '../logic/haptics';
import { useReduceMotion } from './stepMotion';
import { GlassTuneCtx, NO_TUNE, ON_DARK_TINT } from './backdrop';
import { LiquidGroup, LiquidPill } from './LiquidGlass';
import { Tappable } from './Tappable';
import { MARK_W } from './CompanyMark';

/**
 * Figma "v8 · Docket dark" pieces (Luna, 30 Nov): only rows that open something get a slab and
 * a round go button; facts stay flat on the page.
 */

/** Round go button. It's a cue, not its own target: the whole row or card is the tap. */
export function Go({ size = 36, tone = 'slab' }: { size?: number; tone?: 'slab' | 'white' | 'ink' }) {
  const bg = tone === 'white' ? color.tile : tone === 'ink' ? color.onTile : color.slab2;
  const fg = tone === 'slab' ? color.ink : tone === 'white' ? color.onTile : color.tile;
  return (
    <View style={[styles.go, { width: size, height: size, borderRadius: size / 2, backgroundColor: bg }]}>
      <ChevronRight size={Math.round(size * 0.5)} c={fg} />
    </View>
  );
}

/** A row you can open: a graphite pill, the content, a round go button. */
export function SlabRow({
  onPress,
  accessibilityLabel,
  children,
  trailing,
}: {
  onPress: () => void;
  accessibilityLabel?: string;
  children: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <Tappable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={styles.slab}>
      <View style={styles.body}>{children}</View>
      {trailing}
      {/* A plain chevron, as on every other row and on Your company (Edward, 2 Dec: no circle). */}
      <ChevronRight size={16} />
    </Tappable>
  );
}

/**
 * A big figure: $139.00, $30/hr. One colour throughout (Luna, 30 Nov: the dimmer cents weren't
 * needed). `split` and `dim` are kept so callers don't change; they no longer dim anything.
 */
export function Figure({
  text,
  style,
  unit,
}: {
  text: string;
  split?: number;
  style: StyleProp<TextStyle>;
  dim?: string;
  /** A unit after the figure ("/hr") at half its size, on its baseline (Edward, 7 Dec: at full size the slash was the tallest mark on the card). */
  unit?: string;
}) {
  // Rolls when it changes, as Today's amount does (Edward, 6 Dec: the Claims total and a claim's
  // amount snapped to a new value after Mark paid, a scan or a fixed time).
  // Shrinks to fit its line, as iOS's adjustsFontSizeToFit does: on the web that prop did
  // nothing, and a total like $662.40 was cut to "$662...." (measured at 393pt).
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  const size = flat.fontSize ?? 0;
  const [box, setBox] = useState(0);
  const [natural, setNatural] = useState(0);
  const k = box && natural > box ? box / natural : 1;
  const fitted: StyleProp<TextStyle> =
    k < 1 ? [style, styles.tabular, { fontSize: size * k, lineHeight: flat.lineHeight ? flat.lineHeight * k : undefined }] : [style, styles.tabular];
  // A "$" carries side space of its own, about 0.085 of the size (4pt at 48), so a big figure
  // sat in from the text above and below it. Pulled back to line up by eye (measured, 3 Dec).
  const pull = text.startsWith('$') ? -Math.round(size * k * 0.085) : 0;
  return (
    <View style={styles.figureBox} onLayout={(e) => setBox(Math.floor(e.nativeEvent.layout.width - pull))}>
      <View style={[styles.figureRow, unit ? styles.figureUnitRow : null, pull ? { marginLeft: pull } : null]} onLayout={(e) => setNatural(e.nativeEvent.layout.width / k)}>
        <RollText text={text} style={fitted} />
        {unit ? <Text style={[styles.figureUnit, { color: flat.color, fontSize: (size * k) / 2 }]}>{unit}</Text> : null}
      </View>
    </View>
  );
}

/**
 * Space in the amount card, measured on the ink. Label to digits: 13 more than the line boxes
 * give, so 18pt of ink between them, as "Waited" over the timer on Today (it was 5, Edward,
 * 5 Dec). Added to the iOS figure pull (tokens figure()), which this margin would otherwise undo.
 */
const AMOUNT_TOP = ((type.displayTimer.marginTop as number | undefined) ?? 0) + 13;
/** Digits to the basis line: as much ink under the $ as there is over it to the label (it was 13, Edward, 5 Dec). */
const AMOUNT_BASIS = 6;

export const slabGap: ViewStyle = { gap: 10 };

/**
 * Uber's ride list (Luna, 1 Dec): one slab holding a family of rows, each led by its picture,
 * which is what you read first. No tinted strip behind the pictures: the green in the reel was
 * the creator's highlight, not Uber's UI. Every row has the same text grid: the title, then one short line with
 * the figure on its right, then (optionally) one quieter line. No line wraps.
 */
/** The drawn art's tile (ClaimArt and the like). */
const THUMB = 48;

/**
 * Rows after the first draw a hairline over themselves, starting where the text starts, as iOS
 * lists with a picture on each row do (Messages, Contacts) and as the app's own text lists do
 * (ListCard) (Edward, 6 Dec, from Claude's settings list).
 */
const RailPos = createContext({ i: 0, n: 1 });

export function RailList({ children }: { children: ReactNode }) {
  const items = Children.toArray(children).filter(isValidElement);
  return (
    <View style={styles.rail}>
      {items.map((child, i) => (
        <RailPos.Provider key={child.key ?? i} value={{ i, n: items.length }}>
          {child}
        </RailPos.Provider>
      ))}
    </View>
  );
}

export function RailRow({
  art: pic,
  plate,
  title,
  figure,
  figureTone,
  line,
  lineTone,
  meta,
  onPress,
  accessibilityLabel,
  accessibilityHint,
}: {
  art: ReactNode;
  /** The art is a plate with its own edge (a logo): it sits 20 in from the card, the inset every
   * card uses, instead of centred in the 76 column meant for drawn thumbnails. */
  plate?: boolean;
  title: string;
  /** The row's one figure ($46.67, $33/hr), right-aligned like Uber's price. */
  figure?: string;
  figureTone?: 'flag';
  /** One short line: where it stands, or the fact you'd compare. */
  line?: string;
  lineTone?: 'flag' | 'ink' | 'lime';
  /** One quieter line under it. */
  meta?: string;
  onPress: () => void;
  accessibilityLabel?: string;
  /** What tapping does ("Opens the claim"), read after a pause; the name stays the words shown. */
  accessibilityHint?: string;
}) {
  // The name is the words on the row in the order they're seen (WCAG 2.5.3, Label in Name), so
  // "tap Sysco" works for Voice Control and VoiceOver reads what's on screen; anything more goes
  // in the hint. It read the figure before the line, out of the row's order.
  const label = accessibilityLabel ?? [title, line, meta, figure].filter(Boolean).join(', ');
  const { i, n } = useContext(RailPos);
  // The card's 6pt top and bottom breathing room lives in the end rows, not the card, so a row's
  // lime wash reaches the card's edge (Edward, 7 Dec: a dark strip showed round the lit row).
  const ends = { paddingTop: i === 0 ? 14 : 8, paddingBottom: i === n - 1 ? 14 : 8, minHeight: 84 + (i === 0 ? 6 : 0) + (i === n - 1 ? 6 : 0) };
  return (
    <Tappable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={accessibilityHint} onPress={onPress} give={1} opens style={[styles.railRow, ends]}>
      {/* On the lime wash the words flip to ink (Tappable: "flip the content to ink while lit"):
          white on lime read as nothing (Edward, 7 Dec). The art keeps its own tile. */}
      {({ lit }) => {
        const ink = lit ? color.onSignal : null;
        return (
          <>
          {i > 0 ? <View style={[styles.railLine, { left: plate ? 20 + MARK_W + 10 : 20 + THUMB + 14 }]} pointerEvents="none" /> : null}
          <View style={plate ? styles.thumbPlate : styles.thumb}>{pic}</View>
          <View style={styles.body}>
            {/* Names and dates can take a second line; cut short, "J.B. Hunt …" or "Load 482…" loses
                the very thing you'd look for. */}
            {/* One emphasis per row (Edward, 7 Dec: too much bold): with a figure, the figure carries
                the weight and the name is regular, as in the pay chart's legend; without one, the
                name is the row's one bold. */}
            <Text numberOfLines={2} style={[figure ? type.body : type.bodyStrong, { color: ink ?? color.ink }]}>{title}</Text>
            {line ? (
            <Text
              numberOfLines={1}
              style={[type.bodySmall, { color: ink ?? (lineTone === 'flag' ? color.flag : lineTone === 'lime' ? color.signal : lineTone === 'ink' ? color.ink : color.sub) }]}
            >
              {line}
            </Text>
            ) : null}
            {meta ? <Text numberOfLines={2} style={[type.bodySmall, { color: ink ?? color.sub }]}>{meta}</Text> : null}
          </View>
          {/* The figure is its own right-hand column, centred on the row (Luna, 1 Dec): on the status
              line it crowded the words next to it ("By customer $7.25–30/hr"). The text column gives
              way with "…" instead; the figure never wraps or shrinks. */}
          {figure ? (
            <Text numberOfLines={1} style={[type.bodyStrong, styles.money, { color: ink ?? (figureTone === 'flag' ? color.flag : color.ink) }]}>{figure}</Text>
          ) : null}
          {/* A list row ends in a plain chevron, as iOS lists do; the round go button stays on cards.
              Its 30pt circle squeezed the name onto two lines ("Harbor Foods / DC", Edward, 1 Dec). */}
          <ChevronRight size={16} c={ink ?? undefined} />
          </>
        );
      }}
    </Tappable>
  );
}

/**
 * The one lit card on a screen (Edward's lime edge light): money that's yours, or counting now.
 * Never on a red state, a button or a photo. Keep text out of the bottom third, where the light is.
 * `tone="paid"` is the solid lime card for money that came in, with no light.
 */
/**
 * The amount a stop is worth, the same object wherever it appears: Today after you leave, the
 * stop summary, the claim (Edward, 5 Dec). What it is, the amount at the page's figure size, and
 * how it was worked out when nothing below already says so. Lit with the lime light when there's
 * money in it; a stop inside free time gets the plain card.
 */
export function AmountCard({
  label,
  labelColor,
  amount,
  basis,
  lit = true,
  short,
  action,
}: {
  label: string;
  /**
   * Money missing from pay (a settlement that came up short): the card is lit red, not lime.
   * Lime is what you're owed; red is the one place Docket uses for pay that came up short
   * (Edward, 18 Dec: the short figure was lit lime, the colour of money that's fine).
   */
  short?: boolean;
  labelColor?: string;
  amount: string;
  basis?: string;
  lit?: boolean;
  /**
   * One action on the amount (Claims' Scan settlement): a glass pill centred under the figure,
   * over the card's lime glow, as in Edward's reference (6 Dec: a play pill floating in the foot
   * of a lit card). The glow gives the glass something to bend; on a flat card it would be grey.
   */
  /** strong: the white pill, for a step that needs you (Send claim sheet), not glass. */
  action?: { label: string; icon: (c: string) => ReactNode; onPress: () => void; strong?: boolean };
}) {
  return (
    <GlowCard tone={!lit ? 'plain' : short ? 'short' : 'lit'} fill={action && !action.strong ? 0.35 : undefined} style={[lit ? styles.litAmount : styles.plainAmount, action && styles.withAction]}>
      <View accessible accessibilityLabel={`${label}, ${amount}${basis ? `. ${basis}` : ''}`}>
        {/* The status moves when it changes (Mark paid: "Owed to you · Sent" to a lime "Paid in
            full"), the same drift as a rolling digit, so the moment is seen (Edward, 6 Dec). */}
        <Swap
          k={`${labelColor ?? color.sub}|${label}`}
          render={(k) => {
            const cut = k.indexOf('|');
            return <Text style={[type.bodySmall, { color: k.slice(0, cut) }]}>{k.slice(cut + 1)}</Text>;
          }}
        />
        <Figure text={amount} style={[type.displayTimer, styles.amount]} />
        {basis ? (
          <Text style={[type.bodySmall, styles.basis, { color: color.sub }]}>{basis}</Text>
        ) : null}
      </View>
      {action ? <CardAction {...action} /> : null}
    </GlowCard>
  );
}

const ACTION_H = 48;
/**
 * The pill's glass and label stay out of the page picture: the glass sits inside the page it
 * bends, so otherwise it bent a picture of itself (its own label and grey) instead of the glow.
 * Only these two: the pill's 48pt box stays, so the card keeps its height in the picture.
 */
const NO_PICTURE = { dataSet: { noglass: '1' } } as object;

function CardAction({ label, icon, onPress, strong }: { label: string; icon: (c: string) => ReactNode; onPress: () => void; strong?: boolean }) {
  const [w, setW] = useState(0);
  if (strong) {
    return (
      <View style={styles.actionWrap}>
        <Tappable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} give={0.97} highlight="wash" style={[styles.actionHit, styles.actionStrong]}>
          {({ lit }: { lit: boolean }) => (
            <View style={styles.actionRow}>
              {icon(lit ? color.onSignal : color.bg)}
              <Text style={[type.labelControl, { color: lit ? color.onSignal : color.bg }]}>{label}</Text>
            </View>
          )}
        </Tappable>
      </View>
    );
  }
  return (
    <View style={styles.actionWrap}>
      <Tappable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.actionHit}>
        {w ? (
          <View style={styles.actionGlass} pointerEvents="none" {...NO_PICTURE}>
            {/* The app's glass, untuned: the same LiquidPill as the tab bar and header pills. */}
            <GlassTuneCtx.Provider value={CARD_GLASS}>
              <LiquidGroup>
                <LiquidPill w={w} h={ACTION_H} />
              </LiquidGroup>
            </GlassTuneCtx.Provider>
          </View>
        ) : null}
        <View style={styles.actionRow} {...NO_PICTURE} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}>
          {icon(color.ink)}
          <Text style={[type.labelControl, { color: color.ink }]}>{label}</Text>
        </View>
      </Tappable>
    </View>
  );
}

/**
 * The head of a card of times: what it holds, and an Edit pill, as the whole card opens Fix a
 * time (Today at the dock and after leaving, the stop summary).
 */
export function TimesHead({ label = 'Your times', onEdit }: { label?: string; /** Edit as its own button (WCAG 4.1.2, 2.5.3): "Edit your times". */ onEdit?: () => void }) {
  if (onEdit) {
    return (
      <View style={styles.timesHead}>
        <Text accessibilityRole="header" aria-level={2} style={[type.labelSmall, { color: color.sub }]}>{label}</Text>
        <GlassEditPill onPress={onEdit} name={`Edit ${label.toLowerCase()}`} />
      </View>
    );
  }
  return (
    <View style={styles.timesHead} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text style={[type.labelSmall, { color: color.sub }]}>{label}</Text>
      <GlassEditPill />
    </View>
  );
}

/** Glass on a card: the sheet X's (no lift), since it sits on the card, not floating over it. */
const ON_CARD = { ...NO_TUNE, ...ON_DARK_TINT, lift: '0 0 0 transparent' };
/** Scan settlement's glass: on the card, the same clear glass as Edit (glassLook ON_DARK_TINT). */
/**
 * Scan settlement's glass, matched to Edward's reference (7 Dec, a play pill floating in the foot of a
 * lit screen), measured off it: almost no tint (inside reads the backdrop, ~+5) and a light rim all
 * round. No highlights in the ends and no shadow under it (Edward, 8 Dec). The card's light rises behind it (AmountCard: fill from 35%,
 * three times as strong), since clear glass over a near-black card shows nothing. The label measures
 * 4.8–7.1:1 over it (white on the reference's orange is about 3:1).
 */
const CARD_GLASS = {
  ...NO_TUNE,
  tint: 0.05,
  tintRgb: [1, 1, 1] as [number, number, number],
  rim: 'inset 0 1px 0 rgba(255,255,255,0.35), inset 0 0 0 1px rgba(255,255,255,0.25)',
  lift: '0 0 0 transparent',
};

/**
 * The Edit pill: liquid glass, as the sheets' X is (Edward, 6 Dec: it was a flat grey pill). The
 * system's glass with no lift, 32 tall; its glass and label stay out of the page picture, or the
 * glass would bend a copy of itself. With onPress it's the card's Edit button, named "Edit your
 * times" so "Edit" is in its name (WCAG 2.5.3); the card around it is then not a button, so no
 * button holds another (4.1.2).
 */
export function GlassEditPill({ onPress, name }: { onPress?: () => void; name?: string }) {
  return <GlassPill label="Edit" icon={<PencilIcon c={color.ink} size={13} />} onPress={onPress} name={name} />;
}

/**
 * A small liquid-glass pill on a card, the same as the Edit one: a label, maybe an icon. It
 * measures itself so the glass fits a label of any length.
 */
export function GlassPill({
  label,
  icon,
  trail,
  onPress,
  name,
  popup,
  expanded,
}: {
  label: ReactNode;
  icon?: ReactNode;
  /** After the label: a chevron for a pill that opens a menu. */
  trail?: ReactNode;
  onPress?: () => void;
  name?: string;
  /** It opens a menu: said to screen readers, with whether it's open. */
  popup?: boolean;
  expanded?: boolean;
}) {
  const [w, setW] = useState(0);
  const body = (
    <>
      {w ? (
        <View style={styles.actionGlass} pointerEvents="none" {...NO_PICTURE}>
          <GlassTuneCtx.Provider value={ON_CARD}>
            <LiquidGroup>
              <LiquidPill w={w} h={32} pass />
            </LiquidGroup>
          </GlassTuneCtx.Provider>
        </View>
      ) : null}
      <View style={styles.editLabel} {...NO_PICTURE} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}>
        {icon}
        {typeof label === 'string' ? <Text style={[type.labelSmall, { color: color.ink }]}>{label}</Text> : label}
        {trail}
      </View>
    </>
  );
  if (!onPress) return <View style={styles.editWrap}>{body}</View>;
  return (
    <Tappable
      accessibilityRole="button"
      accessibilityLabel={name}
      {...(popup ? { 'aria-haspopup': 'menu' as const, 'aria-expanded': !!expanded, accessibilityState: { expanded: !!expanded } } : null)}
      onPress={onPress}
      hitSlop={8}
      give={0.96}
      highlight="fade"
      style={styles.editWrap}
    >
      {body}
    </Tappable>
  );
}

/**
 * A glass pill that opens a menu of views (Edward, 6 Dec: a dropdown, like his "Monthly"
 * reference). As on iOS 26, the pill becomes the menu: the glass grows out of it, held at its
 * top right, and shrinks back into it when the menu closes (MacStories' iOS 26 review: buttons
 * morph into menus; WWDC25 "Build a SwiftUI app with the new design": menus flow out of Liquid
 * Glass controls). The chosen view is ticked on the leading edge, and the rows are one group, so
 * no rules between them (HIG, Menus). A tap outside, or Escape, closes it.
 *
 * The glass is the app's own liquid glass, the nav bar's (Edward, 7 Dec: the frosted pane was too
 * frosty, with no bend): the page bent at its rim and tinted, drawn at the menu's full size with
 * a rounded box's lens. On the web, as it grows, it's shown through a clip of iOS's continuous
 * corners at the size it has reached; the rim is that path stroked. iOS draws its own glass.
 */
export function GlassMenu<K extends string>({ options, value, onChange, name }: { options: { k: K; label: string }[]; value: K; onChange: (k: K) => void; name: string }) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState({ x: 0, y: 0, w: 0, h: 0 });
  const anchor = useRef<ComponentRef<typeof View>>(null);
  const [p] = useState(() => new Animated.Value(0));
  const reduce = useReduceMotion();
  const current = options.find((o) => o.k === value)?.label ?? '';
  const menuH = MENU_PAD * 2 + MENU_ROW * options.length;
  const openMenu = () => {
    anchor.current?.measureInWindow((x, y, w, h) => {
      setFrom({ x, y, w, h });
      setOpen(true);
      p.setValue(reduce ? 1 : 0);
      if (!reduce) Animated.spring(p, { toValue: 1, useNativeDriver: false, speed: 14, bounciness: 5 }).start();
    });
  };
  const close = (then?: () => void) => {
    const done = () => {
      setOpen(false);
      then?.();
    };
    if (reduce) return done();
    Animated.timing(p, { toValue: 0, duration: 200, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }).start(done);
  };
  // The shape: the pill's size and roundness at 0, the menu's at 1, its top right held still.
  const w = p.interpolate({ inputRange: [0, 1], outputRange: [from.w, MENU_W] });
  const h = p.interpolate({ inputRange: [0, 1], outputRange: [from.h, menuH] });
  const r = p.interpolate({ inputRange: [0, 1], outputRange: [from.h / 2, MENU_R] });
  // The rows come in once the glass is nearly full size, so no word shows half cut off by its edge.
  const rows = p.interpolate({ inputRange: [0.8, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  const label = p.interpolate({ inputRange: [0, 0.3], outputRange: [1, 0], extrapolate: 'clamp' });
  // Web: the outline at the size reached, each frame, as a clip and as the rim.
  const clipEl = useRef<ComponentRef<typeof View>>(null);
  const [outline, setOutline] = useState('');
  useEffect(() => {
    if (!open || !web) return;
    const draw = ({ value: t }: { value: number }) => {
      const cw = from.w + (MENU_W - from.w) * t, ch = from.h + (menuH - from.h) * t, cr = from.h / 2 + (MENU_R - from.h / 2) * t;
      const d = menuPath(MENU_W - cw, cw, ch, cr);
      const el = clipEl.current as unknown as HTMLElement | null;
      if (el) {
        el.style.clipPath = `path('${d}')`;
        el.style.setProperty('-webkit-clip-path', `path('${d}')`);
      }
      setOutline(d);
    };
    draw({ value: (p as unknown as { _value: number })._value ?? 0 });
    const id = p.addListener(draw);
    return () => p.removeListener(id);
  }, [open, from, menuH, p]);
  const rowList = (
    <Animated.View style={[styles.menuRows, { width: MENU_W, height: menuH, opacity: rows }]}>
      {options.map((o) => (
        <Tappable
          key={o.k}
          accessibilityRole="menuitem"
          accessibilityState={{ checked: o.k === value }}
          aria-checked={o.k === value}
          accessibilityLabel={o.label}
          onPress={() => {
            tick();
            // The choice applies once the menu is back in its pill: changed under the glass, the
            // glass shrank over a picture of the page as it was (the old lines bent in it).
            close(() => onChange(o.k));
          }}
          // A grey band under the finger, as a menu row's: lime would read as the chosen one.
          highlight="none"
          style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowOn]}
        >
          <View style={styles.menuCheck}>{o.k === value ? <CheckIcon c={color.ink} size={15} /> : null}</View>
          <Text numberOfLines={1} style={[type.body, styles.menuText]}>
            {o.label}
          </Text>
        </Tappable>
      ))}
    </Animated.View>
  );
  const pillLabel = (
    <Animated.View style={[styles.menuPillLabel, { height: from.h, opacity: label }]} pointerEvents="none">
      <Text style={[type.labelSmall, { color: color.ink }]}>{current}</Text>
      <ChevronDown c={color.ink} size={11} />
    </Animated.View>
  );
  return (
    <>
      {/* While open, the pill is the menu, so its place stays empty rather than showing it twice. */}
      <View ref={anchor} collapsable={false} style={open && styles.gone}>
        <GlassPill label={current} trail={<ChevronDown c={color.ink} size={11} />} onPress={openMenu} name={`${name}: ${current}`} popup expanded={open} />
      </View>
      <Modal transparent visible={open} onRequestClose={() => close()} animationType="none">
        <Pressable style={StyleSheet.absoluteFill} onPress={() => close()} accessible={false} />
        <View
          accessibilityRole="menu"
          accessibilityLabel={name}
          style={[styles.menu, { top: from.y, left: from.x + from.w - MENU_W, width: MENU_W, height: menuH }]}
          pointerEvents="box-none"
        >
          {/* Its shadow, under the glass: on the glass, the clip would cut it off. */}
          <Animated.View style={[styles.menuShadow, { width: w, height: h, borderRadius: r }]} pointerEvents="none" />
          {web ? (
            <>
              <View ref={clipEl} style={styles.menuClip}>
                <GlassTuneCtx.Provider value={MENU_GLASS}>
                  <LiquidGroup>
                    <LiquidPill w={MENU_W} h={menuH} radius={MENU_R} pass />
                  </LiquidGroup>
                </GlassTuneCtx.Provider>
                {pillLabel}
                {rowList}
              </View>
              {outline ? (
                <Svg width={MENU_W} height={menuH} style={styles.menuRimSvg} pointerEvents="none">
                  {/* A 1px light line along the outline. */}
                  <SvgPath d={outline} fill="none" stroke={MENU_RIM_COLOR} strokeWidth={1} />
                </Svg>
              ) : null}
            </>
          ) : (
            <Animated.View style={[styles.menuGlass, { width: w, height: h, borderRadius: r }]}>
              <LiquidPane rim={false} />
              {pillLabel}
              {rowList}
              <Animated.View style={[styles.menuRim, { borderRadius: r }]} pointerEvents="none" />
            </Animated.View>
          )}
        </View>
      </Modal>
    </>
  );
}
/*
 * The menu as iOS draws one (Edward's screenshots of menus in the Claude and ChatGPT apps, 6 Dec,
 * measured at 3x): 250 wide, corners of 33 drawn continuous (the curve runs about 50 in from the
 * corner: fitted to the references' rim, row by row; 26 ran out at 40 and read tight), rows 46
 * apart with 10 above the first and below the last, the leading glyph centred 42 in and the words
 * starting 68 in, and a 1px light rim (70 to 80 of 255 over black).
 */
const MENU_W = 250;
const MENU_R = 33;
const MENU_ROW = 46;
const MENU_PAD = 10;
const MENU_RIM_COLOR = 'rgba(255,255,255,0.26)';
const MENU_RIM = `inset 0 0 0 1px ${MENU_RIM_COLOR}`;
/**
 * The nav bar's glass, its rim drawn by the menu (a CSS ring can't follow continuous corners),
 * with more of the bar's tint (Edward, 7 Dec): a menu holds lines of words over the page, and at
 * the bar's 70% the chart's lime line ran through them. The references' menus are as dense:
 * the page under them reads only as soft shapes.
 */
const MENU_GLASS = { ...NO_TUNE, lift: '0 0 0 transparent', rim: 'none', tint: 0.86, tintRgb: [44 / 255, 44 / 255, 42 / 255] as [number, number, number] };
const web = Platform.OS === 'web';
/** The outline of a w × h box whose right edge is at dx + w: a pill's round ends while it's the pill, iOS's continuous corners once it's a panel. */
function menuPath(dx: number, w: number, h: number, r: number) {
  const X = (x: number) => (x + dx).toFixed(2);
  if (r >= h / 2 - 0.5) {
    const q = h / 2;
    return `M ${X(q)} 0 L ${X(w - q)} 0 A ${q} ${q} 0 0 1 ${X(w - q)} ${h} L ${X(q)} ${h} A ${q} ${q} 0 0 1 ${X(q)} 0 Z`;
  }
  const e = squircleExtent(r, w, h);
  const k = e * SQUIRCLE_RATIO;
  return [
    `M ${X(0)} ${e}`,
    `C ${X(0)} ${k} ${X(k)} 0 ${X(e)} 0`,
    `L ${X(w - e)} 0`,
    `C ${X(w - k)} 0 ${X(w)} ${k} ${X(w)} ${e}`,
    `L ${X(w)} ${h - e}`,
    `C ${X(w)} ${h - k} ${X(w - k)} ${h} ${X(w - e)} ${h}`,
    `L ${X(e)} ${h}`,
    `C ${X(k)} ${h} ${X(0)} ${h - k} ${X(0)} ${h - e}`,
    'Z',
  ].join(' ');
}

export function GlowCard({ children, tone = 'lit', style, fill }: { children: ReactNode; tone?: 'lit' | 'plain' | 'paid' | 'short'; style?: StyleProp<ViewStyle>; fill?: number }) {
  return (
    <View style={[styles.glow, tone === 'lit' && paidGlow?.card, tone === 'short' && flagGlow?.card, tone === 'paid' && styles.paid, style]}>
      {tone === 'lit' ? <EdgeLight at={0.55} to={1} small fill={fill} /> : null}
      {tone === 'short' ? <EdgeLight tone="flag" at={0.55} to={1} small fill={fill} /> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  figureBox: { alignSelf: 'stretch' },
  figureRow: { alignSelf: 'flex-start' },
  figureUnitRow: { flexDirection: 'row', alignItems: 'baseline' },
  figureUnit: { fontFamily: type.h2.fontFamily, letterSpacing: type.h2.letterSpacing },
  tabular: { fontVariant: ['tabular-nums'] },
  timesHead: { height: 32, marginBottom: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  actionWrap: { marginTop: 20, alignItems: 'flex-start' },
  actionHit: { height: ACTION_H, borderRadius: ACTION_H / 2 },
  actionGlass: { position: 'absolute', top: 0, left: 0 },
  // The primary button's white, as a pill in the card's foot.
  actionStrong: { backgroundColor: color.ink },
  actionRow: { height: ACTION_H, paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center', gap: 8 },
  // 24 under the pill, as round the card's other content: at 14 it sat on the glow's rim and
  // read as sliding off the card. Left-aligned with the label and figure: one edge, not two.
  withAction: { paddingBottom: 24 },
  editWrap: { height: 32 },
  menu: { position: 'absolute' },
  menuGlass: { position: 'absolute', top: 0, right: 0, overflow: 'hidden', borderCurve: 'continuous' },
  menuClip: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  menuShadow: { position: 'absolute', top: 0, right: 0, boxShadow: '0 10px 30px rgba(0,0,0,0.35)' },
  menuRimSvg: { position: 'absolute', top: 0, left: 0 },
  menuPillLabel: { position: 'absolute', top: 0, right: 0, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 5 },
  menuRows: { position: 'absolute', top: 0, right: 0, paddingVertical: MENU_PAD },
  menuRim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, boxShadow: MENU_RIM },
  menuRow: { height: MENU_ROW, flexDirection: 'row', alignItems: 'center', paddingRight: 20 },
  // iOS menu text: 17, regular.
  menuText: { fontSize: 17, color: color.ink, flex: 1 },
  menuRowOn: { backgroundColor: 'rgba(255,255,255,0.12)' },
  // The glyph's column: centred 42 in, the words from 68.
  menuCheck: { width: 68, paddingLeft: 22, paddingRight: 6, alignItems: 'center' },
  gone: { opacity: 0 },
  // SF Symbols' pencil before the label, as iOS pairs an icon with a button's word.
  editLabel: { height: 32, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 5 },
  go: { alignItems: 'center', justifyContent: 'center' },
  slab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 72,
    paddingLeft: 20,
    paddingRight: 16,
    paddingVertical: 14,
    borderRadius: 24,
    borderCurve: 'continuous',
    backgroundColor: color.slab,
  },
  body: { flex: 1, minWidth: 0, gap: 2 },
  amount: { color: color.ink, fontVariant: ['tabular-nums'], marginTop: AMOUNT_TOP },
  basis: { marginTop: AMOUNT_BASIS },
  // Lit: 30 over the label too, matching the 30 the glow needs under the digits, so the ink sits
  // centred (it had 10pt more under the digits than over the label, Edward, 5 Dec). Taking 10 off
  // the bottom instead let the glow rise into the digits.
  litAmount: { paddingTop: 30 },
  plainAmount: { paddingBottom: 20 },
  glow: { padding: 20, paddingBottom: 30, borderRadius: 32, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: color.slab },
  paid: { backgroundColor: color.signal, paddingBottom: 20 },
  rail: { borderRadius: 32, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: color.slab },
  // 20 in on the right, as every card's content is (it was 14, so the chevrons sat 6pt right of
  // the "Your company" card's above them, Edward, 3 Dec).
  railRow: { flexDirection: 'row', alignItems: 'center', minHeight: 84, paddingRight: 20, paddingVertical: 8, gap: 10 },
  thumbPlate: { paddingLeft: 20 },
  railLine: { position: 'absolute', top: 0, right: 20, height: 1, backgroundColor: color.line },
  // Drawn art starts 20 in, the edge every card's words and pills start on: centred in a 76 column
  // it sat 6pt left of the total card's label and pill right above it (measured, 7 Dec).
  thumb: { paddingLeft: 20, marginRight: 4, alignItems: 'center', justifyContent: 'center' },
  money: { fontVariant: ['tabular-nums'], fontSize: 17, flexShrink: 0, textAlign: 'right' },
});
