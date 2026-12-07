import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { useReduceMotion } from './stepMotion';
import { CheckIcon, ClockIcon, DocIcon, DollarIcon, HourglassIcon, PinIcon } from './Icons';
import { color, fontFamily, flat, paidGlow, type } from '../theme/tokens';
import { Tappable } from './Tappable';
import { EdgeLight } from './EdgeLight';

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
  /** The next event's state: a rail flowing into the lit step turns lime on its way there. */
  next?: EventState;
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
const GLYPH: Record<EventIcon, (p: { c: string; size: number }) => ReactElement | null> = {
  pin: PinIcon,
  clock: ClockIcon,
  check: CheckIcon,
  hourglass: HourglassIcon,
  dollar: DollarIcon,
  doc: DocIcon,
};

/**
 * The liquid rail (Edward, 7 Dec, after Tessel's cells): a rail behind you flows into each node
 * through a small concave fillet, the way a drop sits on a thread, and a rail running into the
 * lit step turns lime on its way there. Straight, at the rail's own width; the grey rail ahead
 * stays plain. Drawn shapes rather than a blur filter, so the web and the phone match.
 *
 * The fillet: a circle of radius F touching the rail's edge and the node from outside. Its
 * centre is RAIL_W/2 + F out from the rail's middle and NODE_R + F from the node's centre.
 */
const NODE_R = 15;
const RAIL_W = 3;
const F = 5;
const FX = RAIL_W / 2 + F;
const FY = Math.sqrt((NODE_R + F) ** 2 - FX ** 2);
/** Where the fillet meets the node, and how far past the node's edge it reaches. */
const TX = (FX * NODE_R) / (NODE_R + F);
const TY = (FY * NODE_R) / (NODE_R + F);
const r2 = (n: number) => Math.round(n * 100) / 100;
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

/** How long the liquid takes to run down a rail when a step is done; the next node lights as it arrives. */
export const FLOW_MS = 420;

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

/** A CSS transform transition (web): the browser runs it off the main thread. */
const webSlide = (y: string, on: boolean) => ({
  transform: [{ translateY: y } as never],
  ...({
    transitionProperty: 'transform',
    transitionDuration: on ? `${FLOW_MS}ms` : '0ms',
    transitionTimingFunction: 'cubic-bezier(0.65, 0, 0.35, 1)',
  } as object),
});

/**
 * The rail under a node. Behind you, the liquid runs down it when it turns so: white, or white
 * into lime when the lit step is next. It slides down inside the rail (a transform), not grows (a
 * height): a height is laid out by the JS thread, and a 140ms stall elsewhere on Today froze it
 * mid-way and it jumped (measured, 7 Dec). On the web it's a CSS transition, which the browser runs
 * off the main thread; on the phone the native driver runs it on the UI thread.
 */
function Rail({ segment, from, to }: { segment: 'past' | 'upcoming'; from: string; to: string }) {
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
  const liquid =
    from === to ? (
      <View style={[StyleSheet.absoluteFill, { backgroundColor: from }]} />
    ) : (
      // The mock's stops: still white for the first third, lime by three quarters.
      <LinearGradient colors={[from, from, to]} locations={[0, 0.35, 0.75]} style={StyleSheet.absoluteFill} />
    );
  return (
    <View style={[styles.segment, { backgroundColor: RAIL.upcoming }]} onLayout={web ? undefined : (e) => setH(e.nativeEvent.layout.height)}>
      {/* A window slides down over the liquid, which stays where it is (the inner moves back by
          as much as the window moves): the rail fills from the top, white first, lime as it
          reaches the lit step. Sliding the liquid itself brought its lime end in first. */}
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
 * The state a node shows. When the rail above has just filled, the node waits for the liquid to
 * get there before it changes (and pops). Any other change shows in the same render: a frame
 * late, a step being done showed for a frame as a lime node with its new join under it.
 */
function useShownState(state: EventState, above: boolean | undefined): EventState {
  const reduce = useReduceMotion();
  const [shown, setShown] = useState(state);
  const [seen, setSeen] = useState({ state, above });
  const [waiting, setWaiting] = useState(false);
  if (seen.state !== state || seen.above !== above) {
    const flowed = !!above && !seen.above && !reduce;
    setSeen({ state, above });
    if (seen.state !== state) {
      if (flowed) setWaiting(true);
      else {
        setWaiting(false);
        setShown(state);
      }
    }
  }
  useEffect(() => {
    if (!waiting) return;
    // Timed from the same first frame as the rail's flow, so it lights as the liquid gets there.
    let t: ReturnType<typeof setTimeout> | undefined;
    const cancel = afterPaint(() => {
      t = setTimeout(() => {
        setShown(state);
        setWaiting(false);
      }, FLOW_MS * 0.85);
    });
    return () => {
      cancel();
      if (t) clearTimeout(t);
    };
  }, [waiting, state]);
  return waiting ? shown : state;
}

/** A node's fill: done ink, the lit step lime. */
const nodeFill = (st: EventState) => (st === 'current' ? color.signal : color.ink);

/**
 * A step that has just happened (checked in, free time ended, left) settles into its new state:
 * the node dips to 0.8 and springs back with a little overshoot, the way an iOS control confirms
 * a change. Only on a change of state while the screen is open, never on first show, and not
 * under Reduce Motion.
 */
function usePop(state: EventState) {
  const reduce = useReduceMotion();
  const [s] = useState(() => new Animated.Value(1));
  const was = useRef(state);
  useEffect(() => {
    if (was.current === state) return;
    was.current = state;
    if (reduce) return;
    s.setValue(0.8);
    Animated.spring(s, { toValue: 1, speed: 16, bounciness: 12, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [state, reduce, s]);
  return s;
}

const web = Platform.OS === 'web';
const STATE_WORD: Record<EventState, string> = { done: 'done', current: 'current step', upcoming: 'not yet' };

/** Figma "Timeline / Event" (State × Segment): a 30 node with its icon, title, detail, time. */
export function TimelineEventRow({ title, detail, time, state: actual, segment, icon, action, trailing, moved, above, next }: TimelineEvent) {
  const state = useShownState(actual, above);
  const upcoming = state === 'upcoming';
  const Glyph = GLYPH[icon];
  // The current node is lime, so its icon is onSignal (dark): white on lime is 1.2:1 in dark mode.
  const glyph = state === 'done' ? color.bg : state === 'current' ? color.onSignal : color.faint;
  const pop = usePop(state);
  const lit = state !== 'upcoming';
  const fill = nodeFill(state);
  return (
    <View style={styles.ev}>
      <View style={styles.rail}>
        {/* The joins sit under the node: into the rail above (once it has reached this node) and
            the rail below (behind you). Both take the node's own colour. */}
        {/* The pop scales the joins with the node, so they never stick out of it mid-pop. */}
        <Animated.View style={[styles.nodeBox, { transform: [{ scale: pop }] }]}>
          {above && lit ? <Join fill={fill} up /> : null}
          {segment === 'past' && lit ? <Join fill={fill} /> : null}
          <View style={[styles.node, styles[state]]}>
            <Glyph c={glyph} size={15} />
          </View>
        </Animated.View>
        {segment === 'none' ? null : (
          <Rail segment={segment} from={lit ? fill : RAIL.past} to={next === 'current' ? color.signal : lit ? fill : RAIL.past} />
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
        {detail ? <Text style={[type.bodySmall, styles.sub]}>{detail}</Text> : null}
        {action ? (
          <Tappable accessibilityRole="button" onPress={action.onPress} style={[styles.action]}>
            {({ lit }) => <Text style={[type.labelSmall, { color: lit ? color.onSignal : color.bg }]}>{action.label}</Text>}
          </Tappable>
        ) : null}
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
  const at = height && from !== null ? Math.min(0.95, from / height) : null;
  return (
    <View style={[styles.card, glow?.card]} onLayout={glow ? (e) => setHeight(e.nativeEvent.layout.height) : undefined}>
      {/* Rim on every edge, top included (Edward liked it there, 1 Dec). The light from "Free time
          ends" down ramps to full only at the bottom edge, so the last row stays readable. */}
      {glow && at !== null ? <EdgeLight at={at} to={1} /> : null}
      {head}
      {events.map((e, i) => (
        <View key={e.title} onLayout={glow && i === start ? (ev) => setFrom(ev.nativeEvent.layout.y) : undefined}>
          <TimelineEventRow {...e} above={i > 0 && events[i - 1].segment === 'past'} next={events[i + 1]?.state} />
        </View>
      ))}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
      {/* Lit: empty room under the last row, so the brightest strip of the light falls there and
          not behind text, as on the company card (Edward, 1 Dec: the bottom was hard to read). */}
      {glow ? <View style={styles.glowRoom} /> : null}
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
