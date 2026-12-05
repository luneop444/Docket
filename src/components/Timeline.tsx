import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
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
export function TimelineEventRow({ title, detail, time, state, segment, icon, action, trailing, moved }: TimelineEvent) {
  const upcoming = state === 'upcoming';
  const Glyph = GLYPH[icon];
  // The current node is lime, so its icon is onSignal (dark): white on lime is 1.2:1 in dark mode.
  const glyph = state === 'done' ? color.bg : state === 'current' ? color.onSignal : color.faint;
  const pop = usePop(state);
  return (
    <View style={styles.ev}>
      <View style={styles.rail}>
        <Animated.View style={[styles.node, styles[state], { transform: [{ scale: pop }] }]}>
          <Glyph c={glyph} size={15} />
        </Animated.View>
        {segment === 'none' ? null : <View style={[styles.segment, { backgroundColor: RAIL[segment] }]} />}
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
          <TimelineEventRow {...e} />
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
  node: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  done: { backgroundColor: color.ink },
  // Lime, no glow (Edward, 2 Dec).
  current: { backgroundColor: color.signal },
  // Figma: white, 1 line border, a soft shadow (the ink at 8%, blur 6).
  upcoming: { backgroundColor: color.bg, borderWidth: 1, borderColor: color.line, boxShadow: '0 0 6px rgba(28,28,28,0.08)' },
  segment: { flex: 1, width: 3 },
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
