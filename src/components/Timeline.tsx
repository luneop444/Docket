import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import { Fragment, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { useReduceMotion } from './stepMotion';
import { CheckIcon, ClockIcon, DocIcon, DollarIcon, HourglassIcon, PinIcon } from './Icons';
import { color, fontFamily, flat, paidGlow, type } from '../theme/tokens';
import { Tappable } from './Tappable';
import { EdgeLight } from './EdgeLight';
import { holdPictures } from './motionHold';

export type EventState = 'done' | 'current' | 'upcoming';
/** The rail below the event: behind you, still ahead, or nothing (last event). */
export type EventSegment = 'past' | 'upcoming' | 'none';
export type EventIcon = 'pin' | 'clock' | 'check' | 'hourglass' | 'dollar' | 'doc';

export interface TimelineEvent {
  title: string;
  detail?: string;
  time?: string;
  state: EventState;
  segment: EventSegment;
  icon: EventIcon;
  action?: { label: string; onPress: () => void };
  /** In place of the time: Your times puts the time in a pill you can tap. */
  trailing?: ReactNode;
  /** The time in lime: it moved with a change you're making (Your times). */
  moved?: boolean;
  /** The rail above this row is behind you: it flows into this node (the liquid join on top). */
  above?: boolean;
  /** Under the title, in place of the detail line: the watch puts a time you can change there. */
  below?: ReactNode;
}

/**
 * Rails, 3 wide, one signal: behind you or ahead, in the points' own colours (done black,
 * upcoming the light line). The Figma's free grey (#B9C2C8) sat so close to the upcoming line
 * that the path to the lit step vanished in free time while detention's black showed it (23 Nov).
 */
const RAIL: Record<'past' | 'upcoming', string> = {
  past: color.ink,
  upcoming: color.line,
};

/** The node icons, as SF Symbols (mappin, clock, checkmark, hourglass, dollarsign, doc.text). */
const GLYPH: Record<EventIcon, (p: { c: string; size: number; box?: number }) => ReactElement | null> = {
  pin: PinIcon,
  clock: ClockIcon,
  check: CheckIcon,
  hourglass: HourglassIcon,
  dollar: DollarIcon,
  doc: DocIcon,
};

/**
 * The liquid rail (Edward, 7 Dec, after Tessel's cells): a rail behind you flows into each node
 * through a small concave fillet, the way a drop sits on a thread. Straight, at the rail's own
 * width; the grey rail ahead stays plain. No lime on a rail (Edward, 7 Dec): lime means paid,
 * and the lit node already says where you are. Drawn shapes rather than a blur filter, so the web and the phone match.
 *
 * The fillet: a circle of radius F touching the rail's edge and the node from outside. Its
 * centre is RAIL_W/2 + F out from the rail's middle and NODE_R + F from the node's centre.
 */
const NODE_R = 15;
/**
 * Even, so its edges fall on whole pixels at 1x, 2x and 3x (13 and 17 in the 30 node). At 3 they
 * fell on half pixels: the rail (a box, which the browser snaps to pixels) and the joins and lead
 * (SVG, drawn where they are) landed a fraction apart, so the flares came out lopsided with
 * slivers at the seams (Edward, 7 Dec: "all these pixels are broken"). 4 is close to the mock he
 * picked, whose blurred rail drew about 3.6 wide.
 */
export const RAIL_W = 4;
const F = 5;
const FX = RAIL_W / 2 + F;
const FY = Math.sqrt((NODE_R + F) ** 2 - FX ** 2);
/** Where the fillet meets the node, and how far past the node's edge it reaches. */
const TX = (FX * NODE_R) / (NODE_R + F);
const TY = (FY * NODE_R) / (NODE_R + F);
const r2 = (n: number) => Math.round(n * 100) / 100;
/** How much of the rail above the lit step turns lime: short, so it leads in rather than colours the rail. */
const LEAD = 14;
/** The join under a node, in a 30-wide box whose top is the node's centre: both fillets and the
 * bit between them, closed inside the node (which covers it). */
const JOIN_PATH = (() => {
  const c = NODE_R, w = RAIL_W / 2;
  return [
    `M ${r2(c - TX)} ${r2(TY)}`,
    `A ${F} ${F} 0 0 1 ${r2(c - w)} ${r2(FY)}`,
    `L ${r2(c + w)} ${r2(FY)}`,
    `A ${F} ${F} 0 0 1 ${r2(c + TX)} ${r2(TY)}`,
    `L ${r2(c + TX)} ${r2(TY - 6)} L ${r2(c - TX)} ${r2(TY - 6)} Z`,
  ].join(' ');
})();

function Join({ fill, up }: { fill: string; up?: boolean }) {
  return (
    <View pointerEvents="none" style={[styles.join, up ? styles.joinUp : styles.joinDown]}>
      <Svg width={30} height={FY} viewBox={`0 0 30 ${r2(FY)}`} style={up ? styles.flipY : undefined}>
        <Path d={JOIN_PATH} fill={fill} />
      </Svg>
    </View>
  );
}

/**
 * The motion when a step is done (Edward, 7 Dec: "choppy, clunky"). Everything moves, nothing
 * jumps, and every part of it runs off the JS thread (CSS animations on the web, the native driver
 * on the phone), since Today's re-render stalls that thread for 100-200ms right when a step changes:
 *  - the step you finished crossfades to its new colour and settles (a slight dip and back);
 *  - the liquid runs down the next rail (FLOW_MS);
 *  - as it arrives it pours into the next node from the top (FILL_MS), which swells a little;
 *  - a button that goes away ("I checked in") folds up instead of the rows jumping;
 *  - a row that turns up ("Get BOL signed") opens into place.
 */
export const FLOW_MS = 420;
const FILL_MS = 260;
const FADE_MS = 220;
const FOLD_MS = 300;
/** When the next node starts to fill: as the liquid reaches the bottom of the rail. */
const ARRIVE_MS = Math.round(FLOW_MS * 0.8);
const EASE_IN_OUT = 'cubic-bezier(0.65, 0, 0.35, 1)';
const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';

/**
 * Run once the change has been drawn. A step changing re-renders the screen, which keeps the
 * thread busy for ~180ms; a timed animation started at once had used up half its time before its
 * first frame, so the liquid seemed to jump (measured, 7 Dec). Two frames later it's painting.
 */
function afterPaint(cb: () => void): () => void {
  let id = requestAnimationFrame(() => {
    id = requestAnimationFrame(cb);
  });
  return () => cancelAnimationFrame(id);
}

/** A CSS transition on the web (the browser runs transforms and opacity off the main thread). */
const webTransition = (prop: string, ms: number, ease = EASE_IN_OUT) =>
  ({ transitionProperty: prop, transitionDuration: `${ms}ms`, transitionTimingFunction: ease }) as object;
const webSlide = (y: string, on: boolean) => ({
  transform: [{ translateY: y } as never],
  ...webTransition('transform', on ? FLOW_MS : 0),
});

/**
 * The rail under a node. Behind you, the liquid runs down it when it turns so. A window slides
 * down over the liquid (two transforms), so it fills from the top without a height being laid
 * out each frame (a height froze mid-way in a 140ms stall, measured 7 Dec).
 */
function Rail({ segment, from }: { segment: 'past' | 'upcoming'; from: string }) {
  const reduce = useReduceMotion();
  const past = segment === 'past';
  const was = useRef(segment);
  // Only a rail turning past moves; everything else (first show, going back) just is. Worked out
  // in the same render as the change, so the transition is on when the new position lands.
  const [seen, setSeen] = useState(segment);
  const [flowing, setFlowing] = useState(false);
  if (seen !== segment) {
    setSeen(segment);
    setFlowing(segment === 'past' && !reduce);
  }
  const [h, setH] = useState(0);
  const [fill] = useState(() => new Animated.Value(past ? 1 : 0));
  // The whole step (the flow, the fill, the settle) runs without the glass re-picturing the page.
  useEffect(() => {
    if (flowing) holdPictures(FLOW_MS + FILL_MS + 500);
  }, [flowing, segment]);
  useEffect(() => {
    if (web || was.current === segment) return;
    was.current = segment;
    const go = segment === 'past' && !reduce;
    if (!go) return fill.setValue(segment === 'past' ? 1 : 0);
    fill.setValue(0);
    return afterPaint(() =>
      Animated.timing(fill, { toValue: 1, duration: FLOW_MS, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start(),
    );
  }, [segment, reduce, fill]);
  const liquid = <View style={[StyleSheet.absoluteFill, { backgroundColor: from }]} />;
  return (
    <View style={[styles.segment, { backgroundColor: RAIL.upcoming }]} onLayout={web ? undefined : (e) => setH(e.nativeEvent.layout.height)}>
      {web ? (
        <View style={[StyleSheet.absoluteFill, styles.clip, webSlide(past ? '0%' : '-100%', flowing)]}>
          <View style={[StyleSheet.absoluteFill, webSlide(past ? '0%' : '100%', flowing)]}>{liquid}</View>
        </View>
      ) : (
        <Animated.View
          style={[StyleSheet.absoluteFill, styles.clip, { transform: [{ translateY: fill.interpolate({ inputRange: [0, 1], outputRange: [-h, 0] }) }] }]}
        >
          <Animated.View
            style={[StyleSheet.absoluteFill, { transform: [{ translateY: fill.interpolate({ inputRange: [0, 1], outputRange: [h, 0] }) }] }]}
          >
            {liquid}
          </Animated.View>
        </Animated.View>
      )}
    </View>
  );
}

/**
 * What a node shows, and how it got there. When the rail above has just filled, the node waits
 * for the liquid to reach it, then pours (fills from the top). Any other change shows in the same
 * render, as a crossfade: a frame late, a step being done showed for a frame as a lime node with
 * its new join under it. `tick` counts changes, so each one restarts its animation.
 */
type Shown = { st: EventState; prev: EventState | null; kind: 'pour' | 'fade' | null; tick: number };
function useNodeState(state: EventState, above: boolean | undefined): Shown {
  const reduce = useReduceMotion();
  const [cur, setCur] = useState<Shown>({ st: state, prev: null, kind: null, tick: 0 });
  const [seen, setSeen] = useState({ state, above });
  const [waiting, setWaiting] = useState(false);
  const show = (st: EventState, kind: 'pour' | 'fade') =>
    setCur((c) => (c.st === st ? c : { st, prev: c.st, kind: reduce ? null : kind, tick: c.tick + 1 }));
  if (seen.state !== state || seen.above !== above) {
    const flowed = !!above && !seen.above && !reduce;
    setSeen({ state, above });
    if (seen.state !== state) {
      if (flowed) setWaiting(true);
      else {
        setWaiting(false);
        show(state, 'fade');
      }
    }
  }
  useEffect(() => {
    if (!waiting) return;
    // Timed from the same first frame as the rail's flow, so it fills as the liquid gets there.
    let t: ReturnType<typeof setTimeout> | undefined;
    const cancel = afterPaint(() => {
      t = setTimeout(() => {
        show(state, 'pour');
        setWaiting(false);
      }, ARRIVE_MS);
    });
    return () => {
      cancel();
      if (t) clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, state]);
  return cur;
}

/** A node's fill: done ink, the lit step lime. */
const nodeFill = (st: EventState) => (st === 'current' ? color.signal : color.ink);
/** The current node is lime, so its icon is onSignal (dark): white on lime is 1.2:1 in dark mode. */
const glyphInk = (st: EventState) => (st === 'done' ? color.bg : st === 'current' ? color.onSignal : color.faint);
/** How far a join reaches past the node's edge; a node's layer is that much taller each way. */
const J = FY - NODE_R;

/** One look of a node: its circle, its icon and its joins, in a box J taller than it each way. */
function NodeLayer({ st, icon, above, below }: { st: EventState; icon: EventIcon; above: boolean; below: boolean }) {
  const Glyph = GLYPH[icon];
  const lit = st !== 'upcoming';
  const fill = nodeFill(st);
  return (
    <View style={styles.layer} pointerEvents="none">
      {/* The lit step: the last LEAD of the rail above turns lime just before it (Edward, 7 Dec:
          the long fade put lime on unpaid time; with none, a white join on the lime node read
          as a drip). Part of the node, so it pours in and fades out with it. */}
      {above && st === 'current' ? (
        <LinearGradient colors={[RAIL.past, color.signal]} style={styles.lead} pointerEvents="none" />
      ) : null}
      {/* A join is the colour of the rail where it meets the node: lime into the lit step (the
          lead), white into a done one; below, the node's, as is the rail it runs into. */}
      {above && lit ? <Join fill={fill} up /> : null}
      {below && lit ? <Join fill={fill} /> : null}
      <View style={[styles.node, styles.nodeIn, styles[st]]}>
        {/* 15, in a 16 box that starts on a whole pixel (Icons, Glyph): "these icons are
            misplaced" (Edward, 7 Dec) was each one snapped half a pixel off its circle. */}
        <Glyph c={glyphInk(st)} size={15} box={16} />
      </View>
    </View>
  );
}

/**
 * The node. Its new look comes in over the old one: poured from the top (the liquid arriving) or
 * crossfaded (a step you just did), and the node swells or settles as it lands. The joins are
 * part of each look, so their colour changes with the circle's.
 */
function Node({ n, icon, above, below }: { n: Shown; icon: EventIcon; above: boolean; below: boolean }) {
  const pour = n.kind === 'pour';
  const [scale] = useState(() => new Animated.Value(1));
  const [reveal] = useState(() => new Animated.Value(1));
  const [h] = useState(J * 2 + NODE_R * 2 + LEAD);
  useEffect(() => {
    if (n.kind) holdPictures(FILL_MS + 500);
  }, [n.tick, n.kind]);
  useEffect(() => {
    if (web || !n.kind) return;
    reveal.setValue(0);
    Animated.parallel([
      Animated.timing(reveal, { toValue: 1, duration: pour ? FILL_MS : FADE_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.sequence([
        Animated.timing(scale, { toValue: pour ? 1.08 : 0.92, duration: pour ? FILL_MS * 0.6 : 110, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.spring(scale, { toValue: 1, ...SETTLE, useNativeDriver: true }),
      ]),
    ]).start();
  }, [n.tick, n.kind, pour, reveal, scale]);
  const next = <NodeLayer st={n.st} icon={icon} above={above} below={below} />;
  // Every look sits in the same box (room for the joins and lead), at rest or moving: placed
  // straight in the node, a look at rest was pushed down by that room (18pt), measured 7 Dec.
  const old = n.prev && n.kind ? <View style={styles.layerBox}>{<NodeLayer st={n.prev} icon={icon} above={above} below={below} />}</View> : null;
  const still = <View style={styles.layerBox}>{next}</View>;
  if (web) {
    // Keyed by the change, so each one plays its CSS animation from the start.
    const anim = n.kind ? (pour ? styles.swell : styles.settle) : null;
    return (
      <View key={n.tick} style={[styles.nodeBox, anim]}>
        {old}
        {!n.kind ? (
          still
        ) : pour ? (
          // The window is the look's box; the liquid fills the window exactly (a second box
          // inside it doubled the offset, and the node landed a step too high).
          <View style={[styles.layerBox, styles.clip, styles.pourWindow]}>
            <View style={[StyleSheet.absoluteFill, styles.pourLiquid]}>{next}</View>
          </View>
        ) : (
          <View style={[styles.layerBox, styles.fadeIn]}>{next}</View>
        )}
      </View>
    );
  }
  return (
    <Animated.View style={[styles.nodeBox, { transform: [{ scale }] }]}>
      {old}
      {!n.kind ? (
        still
      ) : pour ? (
        <Animated.View style={[styles.layerBox, styles.clip, { transform: [{ translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [-h, 0] }) }] }]}>
          <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [h, 0] }) }] }]}>
            {next}
          </Animated.View>
        </Animated.View>
      ) : (
        <Animated.View style={[styles.layerBox, { opacity: reveal }]}>{next}</Animated.View>
      )}
    </Animated.View>
  );
}

/** The settle after the dip or swell: quick, with a hint of overshoot, as iOS confirms a change. */
const SETTLE = { stiffness: 380, damping: 22, mass: 1 };

/**
 * Folds open and shut: its height and opacity move together, from what its content measures. A
 * button that goes away folds up, so the rows under it move up with it instead of jumping; a row
 * that turns up opens. Keeps showing what it had while it closes. It only clips and fixes its
 * height while it moves; at rest it's an ordinary box, so a join reaching past a row isn't cut
 * and a row that changes size inside it isn't held back.
 */
function Fold({ open, children, appear = false }: { open: boolean; children: ReactNode; appear?: boolean }) {
  const reduce = useReduceMotion();
  const [kept, setKept] = useState<ReactNode>(children);
  if (open && children !== kept) setKept(children);
  const [h, setH] = useState<number | null>(null);
  // A row that turns up starts shut and opens once it has measured itself.
  const [shown, setShown] = useState(!appear || reduce);
  useEffect(() => {
    if (shown || h == null) return;
    return afterPaint(() => setShown(true));
  }, [shown, h]);
  const isOpen = open && shown;
  // Moving: from a change of open until the fold has had time to finish.
  const [was, setWas] = useState(isOpen);
  const [moving, setMoving] = useState(appear && !reduce);
  if (was !== isOpen) {
    setWas(isOpen);
    if (!reduce) setMoving(true);
  }
  // What it shows, a frame behind: the box first gets its height as it is (a CSS transition
  // can't start from "auto"), then the new one, which the transition runs to.
  const [vis, setVis] = useState(isOpen);
  // With Reduce Motion there's nothing to stage: it shows the new state at once.
  if (reduce && vis !== isOpen) setVis(isOpen);
  useEffect(() => {
    if (vis === isOpen || reduce) return;
    return afterPaint(() => setVis(isOpen));
  }, [vis, isOpen, reduce]);
  useEffect(() => {
    if (moving) holdPictures(FOLD_MS + 200);
  }, [moving]);
  useEffect(() => {
    if (!moving || vis !== isOpen) return;
    const t = setTimeout(() => setMoving(false), FOLD_MS + 40);
    return () => clearTimeout(t);
  }, [moving, vis, isOpen]);
  const [v] = useState(() => new Animated.Value(isOpen ? 1 : 0));
  useEffect(() => {
    if (web) return;
    Animated.timing(v, { toValue: vis ? 1 : 0, duration: reduce ? 0 : FOLD_MS, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }).start();
  }, [vis, reduce, v]);
  if (!open && !moving) return null;
  const content = open ? children : kept;
  const measure = (e: { nativeEvent: { layout: { height: number } } }) => setH(e.nativeEvent.layout.height);
  // One structure at rest and moving (only the outer box's style changes), so the content is
  // never remounted when a fold starts or settles.
  const webStyle = moving
    ? [
        styles.clip,
        {
          height: h == null ? 0 : vis ? h : 0,
          opacity: vis ? 1 : 0,
          ...({
            transitionProperty: 'height, opacity',
            transitionDuration: `${FOLD_MS}ms, ${vis ? FOLD_MS : Math.round(FOLD_MS * 0.6)}ms`,
            transitionTimingFunction: EASE_IN_OUT,
          } as object),
        },
      ]
    : null;
  const nativeStyle = moving
    ? [styles.clip, { height: h == null ? 0 : v.interpolate({ inputRange: [0, 1], outputRange: [0, h] }), opacity: v }]
    : null;
  return (
    <Animated.View style={web ? webStyle : nativeStyle}>
      <View onLayout={measure}>{content}</View>
    </Animated.View>
  );
}

const web = Platform.OS === 'web';
const STATE_WORD: Record<EventState, string> = { done: 'done', current: 'current step', upcoming: 'not yet' };

/** Figma "Timeline / Event" (State × Segment): a 30 node with its icon, title, detail, time. */
export function TimelineEventRow({ title, detail, time, state: actual, segment, icon, action, trailing, moved, above, below }: TimelineEvent) {
  const n = useNodeState(actual, above);
  const state = n.st;
  const upcoming = state === 'upcoming';
  const lit = state !== 'upcoming';
  const fill = nodeFill(state);
  return (
    <View style={styles.ev}>
      {/* The node and rail are pictures of what the words already say (the step's state is in the
          title), so screen readers skip them rather than hearing unnamed images (WCAG 1.1.1). */}
      <View style={styles.rail} aria-hidden>
        {/* The joins are part of the node: into the rail above (once it has reached this node)
            and the rail below (behind you), in the node's own colour. */}
        <Node n={n} icon={icon} above={!!above} below={segment === 'past'} />
        {segment === 'none' ? null : (
          <Rail segment={segment} from={lit ? fill : RAIL.past} />
        )}
      </View>
      <View style={styles.text}>
        {/* The step's state is told in words too, not only by the node's fill (WCAG 1.3.1). Web: a
            word after the title only screen readers get; native: the title's VoiceOver label. */}
        <Text
          style={[type.bodyStrong, upcoming ? styles.upcoming_ : styles.ink]}
          accessibilityLabel={web ? undefined : `${title}, ${STATE_WORD[state]}`}
        >
          {title}
          {web ? <Text style={styles.srOnly}>{`, ${STATE_WORD[state]}`}</Text> : null}
        </Text>
        {below ?? (detail ? <Text style={[type.bodySmall, styles.sub]}>{detail}</Text> : null)}
        <Fold open={!!action}>
          {action ? (
            <Tappable accessibilityRole="button" onPress={action.onPress} style={[styles.action]}>
              {({ lit: on }) => <Text style={[type.labelSmall, { color: on ? color.onSignal : color.bg }]}>{action.label}</Text>}
            </Tappable>
          ) : null}
        </Fold>
      </View>
      {trailing ? (
        <View style={styles.trailing}>{trailing}</View>
      ) : time ? (
        <View style={styles.timeWrap}>
          <Text style={[type.body, styles.time, moved ? styles.moved : upcoming ? styles.sub : styles.ink]}>{time}</Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Figma "Timeline": the grey card the events sit in. 20 on three sides; each event carries
 * its own 20 below. `footer`: a quiet action about these times (Fix a time), under the last
 * event, lined up with the event text so it reads as belonging to the rows above it.
 * `glow`: in dark mode the card lights up in lime along its edges from "Free time ends" down,
 * the pay part of the stop: where it's coming in free time, where it's running in detention.
 * See paidGlow in tokens.
 */
export function Timeline({
  events,
  footer,
  glow: lit,
  head,
}: {
  events: TimelineEvent[];
  footer?: ReactNode;
  glow?: boolean;
  /** A line over the events: Your times and its Edit pill, on Today. */
  head?: ReactNode;
}) {
  const glow = lit && paidGlow ? paidGlow : null;
  const start = events.findIndex((e) => e.icon === 'hourglass');
  // Where the light starts: the top of "Free time ends", measured, as a share of the card.
  const [from, setFrom] = useState<number | null>(null);
  const [height, setHeight] = useState(0);
  // Measured once the card stops changing size: while a row folds, the card resizes every frame,
  // and re-rendering every row each frame for the glow stalled the fold for 140ms (measured).
  const settle = useRef<{ h?: number; y?: number; t?: ReturnType<typeof setTimeout> }>({});
  const later = (k: 'h' | 'y', v: number) => {
    const m = settle.current;
    m[k] = v;
    if (m.t) clearTimeout(m.t);
    m.t = setTimeout(() => {
      if (m.h != null) setHeight(m.h);
      if (m.y != null) setFrom(m.y);
    }, 80);
  };
  const at = height && from !== null ? Math.min(0.95, from / height) : null;
  // The rows there when the card first showed; any after that open in.
  const [first] = useState(() => new Set(events.map((e) => e.title)));
  return (
    <View style={[styles.card, glow?.card]} onLayout={glow ? (e) => later('h', e.nativeEvent.layout.height) : undefined}>
      {/* Rim on every edge, top included (Edward liked it there, 1 Dec). The light from "Free time
          ends" down ramps to full only at the bottom edge, so the last row stays readable. */}
      {glow && at !== null ? <EdgeLight at={at} to={1} /> : null}
      {head}
      {events.map((e, i) => (
        <View key={e.title} onLayout={glow && i === start ? (ev) => later('y', ev.nativeEvent.layout.y) : undefined}>
          {/* A row that turns up after the card is on screen ("Get BOL signed") opens into place.
              Only those are wrapped: a fold measures its content, and around every row it re-rendered
              the row on each frame of another row's fold. */}
          {first.has(e.title) ? (
            <TimelineEventRow {...e} above={i > 0 && events[i - 1].segment === 'past'} />
          ) : (
            <Fold open appear>
              <TimelineEventRow {...e} above={i > 0 && events[i - 1].segment === 'past'} />
            </Fold>
          )}
        </View>
      ))}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
      {/* Lit: empty room under the last row, so the brightest strip of the light falls there and
          not behind text, as on the company card (Edward, 1 Dec: the bottom was hard to read). */}
      {glow ? <View style={styles.glowRoom} /> : null}
    </View>
  );
}

/* ---------- Sideways: the Live Activity's timeline ---------- */

/** A palette for the sideways timeline: the island is always dark, the lock card takes the theme. */
export interface RailPalette {
  ink: string;
  sub: string;
  faint: string;
  line: string;
  bg: string;
}

/**
 * How far in from each end the first and last nodes sit: half their label's width, so the label
 * ends at the edge, and never less than the node's own half. The nodes are evenly spaced between
 * (Edward, 7 Dec: columns sized to their labels made the rails between nodes different lengths).
 * The Live Activity can't measure text, so it's given these from the label lengths (`ends`).
 */
export const sideInset = (labelWidth: number) => Math.max(NODE_R, labelWidth / 2);
/** Text widths at 13pt, about 7 a letter: only for the Live Activity, which can't measure. */
export const sideEstimate = (label: string, time: string) => Math.max(label.length, time.length) * 7;

/** The join's path turned on its side (x and y swapped, so each arc turns the other way): drawn
 * in an FY-wide, 30-tall box whose left edge is the node's centre, reaching right. */
const JOIN_PATH_SIDE = (() => {
  const c = NODE_R, w = RAIL_W / 2;
  return [
    `M ${r2(TY)} ${r2(c - TX)}`,
    `A ${F} ${F} 0 0 0 ${r2(FY)} ${r2(c - w)}`,
    `L ${r2(FY)} ${r2(c + w)}`,
    `A ${F} ${F} 0 0 0 ${r2(TY)} ${r2(c + TX)}`,
    `L ${r2(TY - 6)} ${r2(c + TX)} L ${r2(TY - 6)} ${r2(c - TX)} Z`,
  ].join(' ');
})();

function SideJoin({ fill, left }: { fill: string; left?: boolean }) {
  return (
    <View pointerEvents="none" style={[styles.sideJoin, left ? styles.sideJoinLeft : styles.sideJoinRight]}>
      <Svg width={FY} height={30} viewBox={`0 0 ${r2(FY)} 30`} style={left ? styles.flipX : undefined}>
        <Path d={JOIN_PATH_SIDE} fill={fill} />
      </Svg>
    </View>
  );
}

/**
 * The stop's points sideways, for the Dynamic Island and the lock screen (Edward, 7 Dec: "what
 * happened to the liquid timeline?"). Today's timeline turned on its side, piece for piece: the
 * same 30 nodes and symbols, one lit point in lime, the 4 rail black behind you and the line
 * colour ahead, flowing into each node it reaches through the same fillets, with the same short
 * lime lead into the lit point. Each point is a column; the rail between two is the right half of
 * one and the left half of the next. Labels may run wider than their column: "Free time ends"
 * sits between two short ones.
 */
export function SideTimeline({
  steps,
  segs,
  pal,
}: {
  steps: { label: string; time: string; state: EventState; icon: EventIcon }[];
  segs: ('past' | 'upcoming')[];
  pal: RailPalette;
}) {
  // Each point's words, measured: the first and last set how far in the end nodes sit, and each
  // is centred under its node. Hidden until measured, so nothing is drawn in the wrong place.
  const [wide, setWide] = useState<number[]>([]);
  const measured = steps.every((_, i) => wide[i] != null);
  const left = measured ? sideInset(wide[0]) : NODE_R;
  const right = measured ? sideInset(wide[steps.length - 1]) : NODE_R;
  const seen = (i: number, w: number) =>
    setWide((old) => (Math.abs((old[i] ?? -1) - w) < 0.5 ? old : Object.assign([...old], { [i]: w })));
  return (
    <View style={[styles.side, { paddingLeft: left - NODE_R, paddingRight: right - NODE_R }, !measured && styles.unmeasured]}>
      {steps.map((st, i) => {
        const lit = st.state !== 'upcoming';
        const before = segs[i - 1];
        return (
          <Fragment key={`${st.label}-${i}`}>
            {i > 0 ? <SideRail segment={before} pal={pal} /> : null}
            <View style={styles.sidePoint}>
              <SideNode state={st.state} icon={st.icon} before={before} after={segs[i]} pal={pal} />
              {/* Centred under the node at its own width, wider than the node's 30. */}
              <View
                onLayout={(e) => seen(i, e.nativeEvent.layout.width)}
                style={[styles.sideText, { left: NODE_R - (wide[i] ?? 0) / 2 }]}
              >
                <Text numberOfLines={1} style={[type.bodyTiny, styles.sideLine, { color: lit ? pal.ink : pal.sub }, web && styles.inkEase]}>{st.label}</Text>
                {/* Only the lit point's figure: it's the part that changes (where it stands, or
                    what comes next). A done point's time never changes again, so a row of them
                    made the island a feed (Edward, 7 Dec, after Meya Lab's Live Activity rules). */}
                <SideTime text={st.state === 'current' ? st.time || ' ' : ' '} pal={pal} />
              </View>
            </View>
          </Fragment>
        );
      })}
    </View>
  );
}

/**
 * The lit point's figure. When a point lights up its figure fades in as the liquid reaches it; when
 * it goes out its figure fades away, so "2:12 PM" leaves Free time ends as "0m" arrives under
 * Detention. Only a change moves: a card arriving shows its figure as it is.
 */
function SideTime({ text, pal }: { text: string; pal: RailPalette }) {
  const reduce = useReduceMotion();
  const on = text.trim() !== '';
  const [seen, setSeen] = useState({ on, text });
  const [move, setMove] = useState<{ kind: 'in' | 'out'; old: string; tick: number } | null>(null);
  if (seen.on !== on) {
    setSeen({ on, text });
    setMove(web && !reduce ? { kind: on ? 'in' : 'out', old: seen.text, tick: (move?.tick ?? 0) + 1 } : null);
  } else if (seen.text !== text) setSeen({ on, text });
  // Once faded, the old figure goes, so its width no longer holds the column.
  useEffect(() => {
    if (move?.kind !== 'out') return;
    const t = setTimeout(() => setMove(null), FADE_MS + 40);
    return () => clearTimeout(t);
  }, [move]);
  const line = [type.bodyTiny, styles.sideLine, styles.sideTime, { color: pal.sub }];
  // Going out, the old figure stays in its place (in the flow, so it keeps its width) and fades.
  if (move?.kind === 'out') {
    return (
      <Text key={move.tick} numberOfLines={1} style={[...line, styles.sideTimeOut]} aria-hidden>
        {move.old}
      </Text>
    );
  }
  return (
    <Text key={move?.kind === 'in' ? move.tick : 0} numberOfLines={1} style={[...line, move?.kind === 'in' && styles.sideTimeIn]}>
      {text}
    </Text>
  );
}

/**
 * The rail between two points, sideways. When it turns from ahead to behind you the liquid runs
 * along it left to right, as Today's runs down: a window slides over the liquid (two transforms),
 * so nothing is laid out each frame.
 */
function SideRail({ segment, pal }: { segment: 'past' | 'upcoming'; pal: RailPalette }) {
  const reduce = useReduceMotion();
  const past = segment === 'past';
  const [seen, setSeen] = useState(segment);
  const [flowing, setFlowing] = useState(false);
  if (seen !== segment) {
    setSeen(segment);
    setFlowing(segment === 'past' && !reduce && web);
  }
  useEffect(() => {
    if (flowing) holdPictures(FLOW_MS + FILL_MS + 500);
  }, [flowing, segment]);
  if (!web) return <View style={[styles.sideRail, { backgroundColor: past ? pal.ink : pal.line }]} />;
  return (
    <View style={[styles.sideRail, styles.clip, { backgroundColor: pal.line }]}>
      <View style={[StyleSheet.absoluteFill, styles.clip, webSlideX(past ? '0%' : '-100%', flowing)]}>
        <View style={[StyleSheet.absoluteFill, webSlideX(past ? '0%' : '100%', flowing), { backgroundColor: pal.ink }]} />
      </View>
    </View>
  );
}
const webSlideX = (x: string, on: boolean) => ({
  transform: [{ translateX: x } as never],
  ...webTransition('transform', on ? FLOW_MS : 0),
});

/** One look of a sideways node: the lead into it, its joins, the circle and its symbol. */
function SideNodeLayer({ st, icon, before, after, pal }: { st: EventState; icon: EventIcon; before?: 'past' | 'upcoming'; after?: 'past' | 'upcoming'; pal: RailPalette }) {
  const Glyph = GLYPH[icon];
  const lit = st !== 'upcoming';
  const fill = st === 'current' ? color.signal : pal.ink;
  const ink = st === 'done' ? pal.bg : st === 'current' ? color.onSignal : pal.faint;
  return (
    <View style={styles.sideLayer} pointerEvents="none">
      {before === 'past' && st === 'current' ? (
        <LinearGradient colors={[pal.ink, color.signal]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.sideLead} pointerEvents="none" />
      ) : null}
      {before === 'past' && lit ? <SideJoin fill={fill} left /> : null}
      {after === 'past' && lit ? <SideJoin fill={fill} /> : null}
      <View style={[styles.node, st === 'upcoming' ? { backgroundColor: pal.bg, borderWidth: 1, borderColor: pal.line } : { backgroundColor: fill }]}>
        <Glyph c={ink} size={15} box={16} />
      </View>
    </View>
  );
}

/**
 * A sideways node, moving as Today's do, turned on its side: when the rail into it has just
 * filled, it waits for the liquid to arrive and pours in from the left, swelling a little; any
 * other change crossfades and settles (the step just finished dips and comes back).
 */
function SideNode({ state, icon, before, after, pal }: { state: EventState; icon: EventIcon; before?: 'past' | 'upcoming'; after?: 'past' | 'upcoming'; pal: RailPalette }) {
  const n = useNodeState(state, before === 'past');
  useEffect(() => {
    if (n.kind) holdPictures(FILL_MS + 500);
  }, [n.tick, n.kind]);
  const layer = (st: EventState) => <SideNodeLayer st={st} icon={icon} before={before} after={after} pal={pal} />;
  const box = (child: ReactNode, extra?: object | null) => <View style={[styles.sideLayerBox, extra]}>{child}</View>;
  if (!web || !n.kind) return <View style={styles.sideNode}>{box(layer(n.st))}</View>;
  const pour = n.kind === 'pour';
  return (
    <View key={n.tick} style={[styles.sideNode, pour ? styles.swell : styles.settle]}>
      {n.prev ? box(layer(n.prev)) : null}
      {pour ? (
        <View style={[styles.sideLayerBox, styles.clip, styles.pourWindowX]}>
          <View style={[StyleSheet.absoluteFill, styles.pourLiquidX]}>{layer(n.st)}</View>
        </View>
      ) : (
        box(layer(n.st), styles.fadeIn)
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...flat,
    borderRadius: 24,
    borderCurve: 'continuous',
    paddingTop: 20,
    paddingRight: 20,
    paddingLeft: 20,
  },
  ev: { flexDirection: 'row', gap: 12 },
  // Room for the glow under the last event: with its own 20, 32 below the text, 20 above the
  // card's first line (Edward, 3 Dec: 52 below made the card bottom-heavy).
  glowRoom: { height: 12 },
  footer: { paddingLeft: 42, paddingBottom: 20, alignItems: 'flex-start' },
  rail: { width: 30, alignItems: 'center' },
  nodeBox: { width: 30, height: 30, zIndex: 1 },
  clip: { overflow: 'hidden' },
  // A look of a node: the 30 circle with room for its joins above and below.
  // Room above for the joins and the lit step's lead, below for the joins.
  layerBox: { position: 'absolute', left: 0, top: -(J + LEAD), width: 30, height: 30 + 2 * J + LEAD },
  layer: { position: 'absolute', left: 0, top: J + LEAD, width: 30, height: 30 },
  // Ends inside the top join, so the lime runs straight into it.
  lead: { position: 'absolute', left: NODE_R - RAIL_W / 2, top: -(J + LEAD) + 1, width: RAIL_W, height: LEAD + 1 },
  nodeIn: { position: 'absolute', left: 0, top: 0 },
  // Web: CSS animations, run by the browser off the main thread. The node's new look pours in
  // from the top (a window sliding down over it), or fades in; the node swells or settles.
  pourWindow: {
    animationKeyframes: [{ '0%': { transform: 'translateY(-100%)' }, '100%': { transform: 'translateY(0%)' } }],
    animationDuration: `${FILL_MS}ms`,
    animationTimingFunction: EASE_OUT,
    animationFillMode: 'both',
  } as object,
  pourLiquid: {
    animationKeyframes: [{ '0%': { transform: 'translateY(100%)' }, '100%': { transform: 'translateY(0%)' } }],
    animationDuration: `${FILL_MS}ms`,
    animationTimingFunction: EASE_OUT,
    animationFillMode: 'both',
  } as object,
  fadeIn: {
    animationKeyframes: [{ '0%': { opacity: 0 }, '100%': { opacity: 1 } }],
    animationDuration: `${FADE_MS}ms`,
    animationTimingFunction: EASE_IN_OUT,
    animationFillMode: 'both',
  } as object,
  swell: {
    animationKeyframes: [{ '0%': { transform: 'scale(1)' }, '45%': { transform: 'scale(1.08)' }, '100%': { transform: 'scale(1)' } }],
    animationDuration: '420ms',
    animationTimingFunction: EASE_IN_OUT,
  } as object,
  settle: {
    animationKeyframes: [{ '0%': { transform: 'scale(1)' }, '35%': { transform: 'scale(0.92)' }, '100%': { transform: 'scale(1)' } }],
    animationDuration: '360ms',
    animationTimingFunction: EASE_IN_OUT,
  } as object,
  node: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  done: { backgroundColor: color.ink },
  // Lime, no glow (Edward, 2 Dec).
  current: { backgroundColor: color.signal },
  // Figma: white, 1 line border, a soft shadow (the ink at 8%, blur 6).
  upcoming: { backgroundColor: color.bg, borderWidth: 1, borderColor: color.line, boxShadow: '0 0 6px rgba(28,28,28,0.08)' },
  segment: { flex: 1, width: RAIL_W, overflow: 'hidden' },
  // A join's box starts at the node's centre (down) or ends there (up, drawn flipped).
  join: { position: 'absolute', left: 0, width: 30, height: FY },
  joinDown: { top: NODE_R },
  joinUp: { top: NODE_R - FY },
  flipY: { transform: [{ scaleY: -1 }] },
  flipX: { transform: [{ scaleX: -1 }] },
  side: { flexDirection: 'row', alignItems: 'flex-start', height: 30 + 6 + 34 },
  unmeasured: { opacity: 0 },
  sidePoint: { width: 30 },
  sideRail: { flex: 1, height: RAIL_W, marginTop: NODE_R - RAIL_W / 2 },
  sideNode: { width: 30, height: 30, zIndex: 1 },
  // A sideways node's look: the circle with room on the left for the lead and joins, and on the
  // right for its join; the look itself sits J + LEAD in.
  sideLayerBox: { position: 'absolute', top: 0, left: -(J + LEAD), width: 30 + 2 * J + LEAD, height: 30 },
  sideLayer: { position: 'absolute', top: 0, left: J + LEAD, width: 30, height: 30 },
  pourWindowX: {
    animationKeyframes: [{ '0%': { transform: 'translateX(-100%)' }, '100%': { transform: 'translateX(0%)' } }],
    animationDuration: `${FILL_MS}ms`,
    animationTimingFunction: EASE_OUT,
    animationFillMode: 'both',
  } as object,
  pourLiquidX: {
    animationKeyframes: [{ '0%': { transform: 'translateX(100%)' }, '100%': { transform: 'translateX(0%)' } }],
    animationDuration: `${FILL_MS}ms`,
    animationTimingFunction: EASE_OUT,
    animationFillMode: 'both',
  } as object,
  sideTimeOut: {
    animationKeyframes: [{ '0%': { opacity: 1 }, '100%': { opacity: 0 } }],
    animationDuration: `${FADE_MS}ms`,
    animationTimingFunction: EASE_IN_OUT,
    animationFillMode: 'both',
  } as object,
  sideTimeIn: {
    animationKeyframes: [{ '0%': { opacity: 0 }, '100%': { opacity: 1 } }],
    animationDuration: `${FADE_MS}ms`,
    animationDelay: `${ARRIVE_MS}ms`,
    animationTimingFunction: EASE_IN_OUT,
    animationFillMode: 'both',
  } as object,
  inkEase: { transitionProperty: 'color', transitionDuration: `${FADE_MS}ms`, transitionTimingFunction: EASE_IN_OUT } as object,
  sideJoin: { position: 'absolute', top: 0, width: FY, height: 30 },
  sideJoinRight: { left: NODE_R },
  sideJoinLeft: { left: NODE_R - FY },
  sideLead: { position: 'absolute', top: NODE_R - RAIL_W / 2, left: -(J + LEAD), width: LEAD + 1, height: RAIL_W },
  sideText: { position: 'absolute', top: 30 + 6, alignItems: 'center' },
  sideLine: { lineHeight: 17, textAlign: 'center' },
  sideTime: { fontVariant: ['tabular-nums'] },
  // Read by screen readers, not drawn (web only).
  srOnly: {
    position: 'absolute',
    width: 1,
    height: 1,
    overflow: 'hidden',
    ...({ clipPath: 'inset(50%)', whiteSpace: 'nowrap' } as object),
  },
  // 4 above the title, 20 below the last line, 2 between.
  text: { flex: 1, minWidth: 0, gap: 2, paddingTop: 4, paddingBottom: 20 },
  // Times are data, not titles: Body/Regular, lined up with the title (09 · clarity pass).
  timeWrap: { paddingTop: 4 },
  // A pill sits 6 higher than a plain time, so its text lines up with the title.
  trailing: { marginTop: -3 },
  moved: { color: color.signal },
  ink: { color: color.ink },
  sub: { color: color.sub },
  upcoming_: { color: color.sub, fontFamily: fontFamily.regular },
  time: { fontVariant: ['tabular-nums'] },
  // Figma "I checked in": 124 × 44, black capsule (buttons are pills), 15 semibold white.
  action: {
    marginTop: 8,
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 22,
    backgroundColor: color.ink,
    alignSelf: 'flex-start',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.85 },
});
