/**
 * Docket's Live Activity: the Dynamic Island and lock screen card for a stop
 * (Figma "Live Activity · Dynamic Island", node 144:223).
 *
 * The layout function below is compiled to SwiftUI by expo-widgets, so it can
 * only use @expo/ui/swift-ui views and modifiers: no hooks, no imports of our
 * own, and no values from module scope. Colors are written out inline for
 * that reason (lime = color.signal #D4F54C).
 *
 * Each stage has one job (logic/island.ts). Expanded: the label and big number beside the
 * camera on the left, one fact on the right, then the stop's timeline sideways (Arrived →
 * Checked in → Free time ends → Detention, as on the Today card; Edward, 2 Dec), or the BOL
 * button once you've left, then where. The lock screen card is the same, stacked. During free
 * time a ring leads the compact island and the timeline's free-time line fills; both are
 * SwiftUI timer progress views, so iOS animates them with the app closed.
 *
 * `until` / `from` are real epoch times in ms (free time's end and start). iOS draws `until`
 * as a live timer that counts down to it during free time and up from it once detention
 * starts, so the island keeps ticking with the app closed. Both are 0 when the timer should
 * not show (the demo clock, which runs a minute per second, and the end stages).
 */
import { Capsule, Circle, HStack, Image, ProgressView, Rectangle, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  activityBackgroundTint,
  font,
  fixedSize,
  foregroundStyle,
  frame,
  lineLimit,
  monospacedDigit,
  padding,
  progressViewStyle,
  resizable,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity } from 'expo-widgets';

export interface DocketActivityProps {
  /** The compact island's text: whole dollars ("$16"), "BOL", the countdown in free time's last hour, or '' for none. */
  compact: string;
  compactLime: boolean;
  /** Small label over the big number, e.g. "Free time left". */
  label: string;
  value: string;
  valueLime: boolean;
  /** The one fact on the right, e.g. "Pay starts" / "4:00 PM". */
  metaLabel: string;
  meta: string;
  /** Free time: share still left, 1 → 0. Otherwise -1. */
  progress: number;
  /** Call to action under the numbers, e.g. "Add your BOL". Empty for none. */
  action: string;
  line: string;
  /** Timeline times ("1:12 PM", or the running detention for t4; '' for not yet). */
  t1: string;
  t2: string;
  t3: string;
  t4: string;
  /** Timeline points as Today has them: labels, SF Symbol names, and 'done' | 'current' | 'upcoming'. */
  l1: string;
  l2: string;
  l3: string;
  l4: string;
  i1: string;
  i2: string;
  i3: string;
  i4: string;
  st1: string;
  st2: string;
  st3: string;
  st4: string;
  /** How far in the first and last nodes sit past their own edge, so their labels end at the edges (Timeline, sideInset). */
  pl: number;
  pr: number;
  /** The rail after each of the first three points: 'past' (behind you) or 'upcoming'. */
  r1: string;
  r2: string;
  r3: string;
  /** Epoch ms free time ends (live timer), or 0 for none. */
  until: number;
  /** Epoch ms free time started, for the draining bar and ring, or 0. */
  from: number;
  /**
   * file:// URL of the logo (the lime hourglass) in the App Group folder the app shares with
   * the widget; the app copies it there. Empty: the lime bar stands in.
   */
  mark: string;
}

function DocketActivity(p: DocketActivityProps) {
  'widget';
  const lime = '#D4F54C';
  const dim = '#9B9B9F';
  const white = '#FFFFFF';
  const timed = p.until > 0;
  const free = p.progress >= 0;
  const live = timed && p.from > 0;
  const accent = p.compactLime ? lime : white;

  const timer = (size: number, color: string) => (
    <Text
      date={new Date(p.until)}
      dateStyle="timer"
      modifiers={[font({ size, weight: 'semibold' }), monospacedDigit(), foregroundStyle(color)]}
    />
  );
  // Docket's logo: the lime hourglass (124 × 240), as Live Activities lead with the app's mark.
  const logo = (h: number) =>
    p.mark ? (
      <Image uiImage={p.mark} modifiers={[resizable(), frame({ width: (h * 124) / 240, height: h })]} />
    ) : (
      <Capsule modifiers={[frame({ width: 6, height: h }), foregroundStyle(lime)]} />
    );
  // Free time draining: live from the real clock when there is one, else the last value sent.
  const drain = (style: 'circular' | 'linear', mods: ReturnType<typeof frame>[]) =>
    live ? (
      <ProgressView
        timerInterval={{ lower: new Date(p.from), upper: new Date(p.until) }}
        countsDown
        modifiers={[progressViewStyle(style), tint(white), ...mods]}
      />
    ) : (
      <ProgressView value={p.progress} modifiers={[progressViewStyle(style), tint(white), ...mods]} />
    );

  // During live detention the big amount only changes when the app sends it, so the timeline's
  // Detention time is the live timer (counting up from when pay started). It used to be the fact
  // on the right, which put two detention durations on the card (Edward, 7 Dec); that's the rate.
  const liveDetention = timed && !free;
  const value = (size: number) =>
    free && timed ? (
      timer(size, white)
    ) : (
      <Text modifiers={[font({ size, weight: 'semibold' }), monospacedDigit(), foregroundStyle(p.valueLime ? lime : white)]}>
        {p.value}
      </Text>
    );
  const labelText = (
    <Text modifiers={[font({ size: 13, weight: 'medium' }), foregroundStyle(dim), lineLimit(1)]}>{p.label}</Text>
  );
  // The one fact, only once you've left ("Waited 1h 48m"): beside the number, on its line, at
  // body size (Overlays, ActivityBody). Empty before that: the rate never changed what a driver did.
  const hasMeta = p.meta !== '';
  const metaText = (
    <HStack spacing={4}>
      <Text modifiers={[font({ size: 16 }), foregroundStyle(dim)]}>{p.metaLabel}</Text>
      <Text modifiers={[font({ size: 16, weight: 'semibold' }), monospacedDigit(), foregroundStyle(white)]}>{p.meta}</Text>
    </HStack>
  );
  const valueRow = (size: number) => (
    <HStack alignment="firstTextBaseline" spacing={10}>
      {value(size)}
      <Spacer />
      {hasMeta ? metaText : null}
    </HStack>
  );

  // The timeline: Today's, turned on its side (Edward, 7 Dec), as the app draws it in Overlays
  // (SideTimeline). One lit point in lime; the 4pt rail white behind you, grey ahead; 30pt nodes
  // with the same symbols. Each point is a column; the rail between two is the right half of one
  // and the left half of the next. The fillets where the rail meets a node are paths, which a
  // Live Activity can't draw from here, so on the phone the rail meets the node square.
  const track = '#3A3A3C';
  const labels = [p.l1, p.l2, p.l3, p.l4];
  const icons = [p.i1, p.i2, p.i3, p.i4];
  const times = [p.t1, p.t2, p.t3, p.t4];
  const states = [p.st1, p.st2, p.st3, p.st4];
  const rails = [p.r1, p.r2, p.r3];
  // Evenly spaced nodes with rails between them; each label centred under its node at its own
  // width (fixed size in a 30 frame, so it spreads both ways).
  const rail = (r: string, lead: boolean) => {
    const c = r === 'past' ? white : track;
    const bar = <Rectangle modifiers={[frame({ maxWidth: 10000, minHeight: 4, maxHeight: 4 }), foregroundStyle(c)]} />;
    return (
      <HStack spacing={0} modifiers={[padding({ top: 13 })]}>
        {bar}
        {/* The short lime lead into the lit point. */}
        {lead ? (
          <Rectangle
            modifiers={[
              frame({ width: 14, height: 4 }),
              foregroundStyle({ type: 'linearGradient', colors: [white, lime], startPoint: { x: 0, y: 0.5 }, endPoint: { x: 1, y: 0.5 } }),
            ]}
          />
        ) : null}
      </HStack>
    );
  };
  const point = (i: number) => {
    const st = states[i];
    const lit = st !== 'upcoming';
    const fill = st === 'current' ? lime : white;
    const glyph = st === 'done' ? '#000000' : st === 'current' ? '#1C1C1C' : dim;
    return (
      <VStack alignment="center" spacing={6} modifiers={[frame({ width: 30 })]}>
        <ZStack>
          {lit ? (
            <Circle modifiers={[frame({ width: 30, height: 30 }), foregroundStyle(fill)]} />
          ) : (
            <ZStack>
              <Circle modifiers={[frame({ width: 30, height: 30 }), foregroundStyle(track)]} />
              <Circle modifiers={[frame({ width: 28, height: 28 }), foregroundStyle('#000000')]} />
            </ZStack>
          )}
          <Image systemName={icons[i] as 'mappin'} modifiers={[font({ size: 15, weight: 'medium' }), foregroundStyle(glyph)]} />
        </ZStack>
        <VStack alignment="center" spacing={0} modifiers={[fixedSize()]}>
          <Text modifiers={[font({ size: 13 }), foregroundStyle(lit ? white : dim), lineLimit(1)]}>{labels[i]}</Text>
          {i === 3 && liveDetention && st === 'current' ? (
            timer(13, dim)
          ) : (
            <Text modifiers={[font({ size: 13 }), monospacedDigit(), foregroundStyle(dim), lineLimit(1)]}>{st === 'current' ? times[i] || ' ' : ' '}</Text>
          )}
        </VStack>
      </VStack>
    );
  };
  const timeline = (
    <HStack alignment="top" spacing={0} modifiers={[padding({ leading: p.pl, trailing: p.pr })]}>
      {point(0)}
      {rail(rails[0], states[1] === 'current' && rails[0] === 'past')}
      {point(1)}
      {rail(rails[1], states[2] === 'current' && rails[1] === 'past')}
      {point(2)}
      {rail(rails[2], states[3] === 'current' && rails[2] === 'past')}
      {point(3)}
    </HStack>
  );
  const main = p.action ? (
    <ZStack>
      {/* Today's own button (Button, small): a 46 white pill, 15 semibold black. Lime is money. */}
      <Capsule modifiers={[frame({ maxWidth: 10000, minHeight: 46, maxHeight: 46 }), foregroundStyle(white)]} />
      <Text modifiers={[font({ size: 15, weight: 'semibold' }), foregroundStyle('#000000')]}>{p.action}</Text>
    </ZStack>
  ) : (
    timeline
  );
  // The island is glanced at in the cab: where you are goes, so the timeline can be read.
  // The lock screen card has the room and keeps it.
  const bottom = (
    <VStack alignment="leading" spacing={10}>
      {main}
      <Text modifiers={[font({ size: 13 }), foregroundStyle(dim), lineLimit(1)]}>{p.line}</Text>
    </VStack>
  );

  return {
    banner: (
      <VStack alignment="leading" spacing={12} modifiers={[padding({ all: 14 }), activityBackgroundTint('#1C1C1C')]}>
        {/* The label over its number on one edge; the logo small, beside the label. */}
        <VStack alignment="leading" spacing={2}>
          <HStack spacing={6}>
            {logo(14)}
            {labelText}
          </HStack>
          {valueRow(32)}
        </VStack>
        {bottom}
      </VStack>
    ),
    // Free time: a draining ring says how much is left at a glance. After that, the logo.
    compactLeading: free ? drain('circular', [frame({ width: 18, height: 18 })]) : logo(20),
    // Free time: the live countdown, only in its last hour (the app sends '' before that: over
    // an hour it doesn't fit). Otherwise the app's text: whole dollars, or "BOL".
    compactTrailing: free && timed && p.compact !== '' ? (
      timer(14, accent)
    ) : (
      <Text modifiers={[font({ size: 14, weight: 'semibold' }), monospacedDigit(), foregroundStyle(accent)]}>
        {p.compact}
      </Text>
    ),
    minimal: free ? drain('circular', [frame({ width: 18, height: 18 })]) : logo(20),
    // Beside the camera, only the label. The number starts under the camera, then the
    // timeline (or the button).
    expandedLeading: <VStack alignment="leading" modifiers={[padding({ leading: 8, top: 4 })]}>{labelText}</VStack>,
    expandedBottom: (
      <VStack alignment="leading" spacing={8} modifiers={[padding({ horizontal: 6, bottom: 4 })]}>
        {valueRow(32)}
        {main}
      </VStack>
    ),
  };
}

export default createLiveActivity<DocketActivityProps>('DocketStop', DocketActivity);
