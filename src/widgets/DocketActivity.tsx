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
import { Capsule, Circle, HStack, Image, ProgressView, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  activityBackgroundTint,
  font,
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
  /** Short text for the compact island when there is no timer, e.g. "$10.50", "BOL". */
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
  /** Timeline states: 'done' | 'now' | 'next' | 'skipped'. */
  st1: string;
  st2: string;
  st3: string;
  st4: string;
  /** How full each line between steps is, 0–1 (f3 is the lime, paid one). */
  f1: number;
  f2: number;
  f3: number;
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
  // The fact, one line at the label's size (Edward, 7 Dec: as its own label over a 17pt number
  // it was a second hierarchy beside the big one): "Then $20/hr", the value in white.
  const metaText = (
    <HStack spacing={4}>
      <Text modifiers={[font({ size: 13, weight: 'medium' }), foregroundStyle(dim)]}>{p.metaLabel}</Text>
      <Text modifiers={[font({ size: 13, weight: 'semibold' }), monospacedDigit(), foregroundStyle(white)]}>{p.meta}</Text>
    </HStack>
  );

  // The timeline. Each step is a column with its dot centered; the line between two dots is the
  // right half of one column and the left half of the next.
  const track = '#3A3A3C';
  const icons = ['mappin', 'checkmark', 'hourglass', 'dollarsign'] as const;
  const labels = ['Arrived', 'Checked in', 'Pay starts', 'Detention'];
  const times = [p.t1, p.t2, p.t3, p.t4];
  const states = [p.st1, p.st2, p.st3, p.st4];
  const fills = [p.f1, p.f2, p.f3];
  const halfLine = (seg: number, second: boolean) => {
    if (seg < 0 || seg > 2) return <Capsule modifiers={[frame({ maxWidth: 10000, minHeight: 3, maxHeight: 3 }), foregroundStyle('#00000000')]} />;
    const color = seg === 2 ? lime : white;
    // Free time's line fills live from the real clock: first half, then second half.
    if (seg === 1 && live && free) {
      const mid = p.from + (p.until - p.from) / 2;
      return (
        <ProgressView
          timerInterval={second ? { lower: new Date(mid), upper: new Date(p.until) } : { lower: new Date(p.from), upper: new Date(mid) }}
          countsDown={false}
          modifiers={[progressViewStyle('linear'), tint(color), frame({ maxWidth: 10000 })]}
        />
      );
    }
    const f = Math.min(1, Math.max(0, second ? fills[seg] * 2 - 1 : fills[seg] * 2));
    return <ProgressView value={f} modifiers={[progressViewStyle('linear'), tint(color), frame({ maxWidth: 10000 })]} />;
  };
  const step = (i: number) => {
    const st = states[i];
    const paid = i === 3 && (st === 'now' || st === 'done');
    const on = paid || st === 'done';
    const dotColor = paid ? lime : on ? white : track;
    const glyph = on ? (paid ? '#1C1C1C' : '#000000') : dim;
    return (
      <VStack alignment="center" spacing={3} modifiers={[frame({ maxWidth: 10000 })]}>
        <HStack spacing={0}>
          {halfLine(i - 1, true)}
          <ZStack>
            <Circle modifiers={[frame({ width: 24, height: 24 }), foregroundStyle(dotColor)]} />
            <Image systemName={icons[i]} modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle(glyph)]} />
          </ZStack>
          {halfLine(i, false)}
        </HStack>
        <Text modifiers={[font({ size: 13, weight: 'medium' }), foregroundStyle(on ? white : dim), lineLimit(1)]}>{labels[i]}</Text>
        {i === 3 && liveDetention ? (
          timer(13, lime)
        ) : (
          <Text modifiers={[font({ size: 13 }), monospacedDigit(), foregroundStyle(st === 'now' ? lime : dim), lineLimit(1)]}>
            {times[i] || (st === 'skipped' ? 'Not tapped' : ' ')}
          </Text>
        )}
      </VStack>
    );
  };
  const timeline = (
    <HStack spacing={0}>
      {step(0)}
      {step(1)}
      {step(2)}
      {step(3)}
    </HStack>
  );
  const main = p.action ? (
    <ZStack>
      <Capsule modifiers={[frame({ maxWidth: 10000, minHeight: 40, maxHeight: 40 }), foregroundStyle(lime)]} />
      <Text modifiers={[font({ size: 15, weight: 'semibold' }), foregroundStyle('#1C1C1C')]}>{p.action}</Text>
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
        <VStack alignment="leading" spacing={2}>
          <HStack spacing={12}>
            {labelText}
            <Spacer />
            {metaText}
          </HStack>
          <HStack spacing={10}>
            {logo(30)}
            {value(30)}
          </HStack>
        </VStack>
        {bottom}
      </VStack>
    ),
    // Free time: a draining ring says how much is left at a glance. After that, the logo.
    compactLeading: free ? drain('circular', [frame({ width: 18, height: 18 })]) : logo(20),
    compactTrailing: timed ? (
      timer(14, accent)
    ) : (
      <Text modifiers={[font({ size: 14, weight: 'semibold' }), monospacedDigit(), foregroundStyle(accent)]}>
        {p.compact}
      </Text>
    ),
    minimal: free ? drain('circular', [frame({ width: 18, height: 18 })]) : logo(20),
    // Beside the camera, one row of small text: the label left, the fact right. The big number
    // under it, then the timeline (or the BOL button).
    expandedLeading: <VStack alignment="leading" modifiers={[padding({ leading: 8, top: 4 })]}>{labelText}</VStack>,
    expandedTrailing: <VStack alignment="trailing" modifiers={[padding({ trailing: 8, top: 4 })]}>{metaText}</VStack>,
    expandedBottom: (
      <VStack alignment="leading" spacing={8} modifiers={[padding({ horizontal: 6, bottom: 4 })]}>
        {value(28)}
        {main}
      </VStack>
    ),
  };
}

export default createLiveActivity<DocketActivityProps>('DocketStop', DocketActivity);
