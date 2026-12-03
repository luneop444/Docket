/**
 * Docket's Live Activity: the Dynamic Island and lock screen card for a stop
 * (Figma "Live Activity · Dynamic Island", node 144:223).
 *
 * The layout function below is compiled to SwiftUI by expo-widgets, so it can
 * only use @expo/ui/swift-ui views and modifiers: no hooks, no imports of our
 * own, and no values from module scope. Colors are written out inline for
 * that reason (lime = color.signal #D4F54C).
 *
 * Each stage has one job (logic/island.ts). Expanded and the lock screen share one shape:
 * a small label over the big number, one fact on the right, then the free-time bar or the
 * call to action, then where. During free time a ring leads the compact island and a bar
 * drains under the numbers; both are SwiftUI timer progress views, so iOS animates them with
 * the app closed.
 *
 * `until` / `from` are real epoch times in ms (free time's end and start). iOS draws `until`
 * as a live timer that counts down to it during free time and up from it once detention
 * starts, so the island keeps ticking with the app closed. Both are 0 when the timer should
 * not show (the demo clock, which runs a minute per second, and the end stages).
 */
import { Capsule, HStack, Image, ProgressView, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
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
  /** Short text for the compact island when there is no timer, e.g. "$10.50", "Snap BOL". */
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
  /** Call to action under the numbers, e.g. "Snap your signed BOL". Empty for none. */
  action: string;
  line: string;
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

  // During live detention the big amount only changes when the app sends it, so the fact on the
  // right becomes the live detention timer instead of a waited time that could go stale.
  const liveDetention = timed && !free;
  const metaLabel = liveDetention ? 'Detention' : p.metaLabel;
  const value = (size: number) =>
    free && timed ? (
      timer(size, white)
    ) : (
      <Text modifiers={[font({ size, weight: 'semibold' }), monospacedDigit(), foregroundStyle(p.valueLime ? lime : white)]}>
        {p.value}
      </Text>
    );
  const numbers = (logoH: number, valueSize: number) => (
    <HStack alignment="bottom" spacing={10}>
      {logo(logoH)}
      <VStack alignment="leading" spacing={2}>
        <Text modifiers={[font({ size: 13, weight: 'medium' }), foregroundStyle(dim), lineLimit(1)]}>{p.label}</Text>
        {value(valueSize)}
      </VStack>
      <Spacer />
      <VStack alignment="trailing" spacing={2}>
        <Text modifiers={[font({ size: 13, weight: 'medium' }), foregroundStyle(dim)]}>{metaLabel}</Text>
        {liveDetention ? (
          timer(17, white)
        ) : (
          <Text modifiers={[font({ size: 17, weight: 'semibold' }), monospacedDigit(), foregroundStyle(white)]}>{p.meta}</Text>
        )}
      </VStack>
    </HStack>
  );
  const bottom = (
    <VStack alignment="leading" spacing={10}>
      {free ? drain('linear', []) : null}
      {p.action ? (
        <ZStack>
          <Capsule modifiers={[frame({ maxWidth: 10000, minHeight: 40, maxHeight: 40 }), foregroundStyle(lime)]} />
          <Text modifiers={[font({ size: 15, weight: 'semibold' }), foregroundStyle('#1C1C1C')]}>{p.action}</Text>
        </ZStack>
      ) : null}
      <Text modifiers={[font({ size: 13 }), foregroundStyle(dim), lineLimit(1)]}>{p.line}</Text>
    </VStack>
  );

  return {
    banner: (
      <VStack alignment="leading" spacing={12} modifiers={[padding({ all: 16 }), activityBackgroundTint('#1C1C1C')]}>
        {numbers(30, 30)}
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
    // Everything sits in the bottom region, full width: label and number on the left, the fact
    // on the right, so the leading/trailing columns beside the camera stay empty.
    expandedBottom: (
      <VStack alignment="leading" spacing={12} modifiers={[padding({ horizontal: 6, bottom: 4 })]}>
        {numbers(30, 30)}
        {bottom}
      </VStack>
    ),
  };
}

export default createLiveActivity<DocketActivityProps>('DocketStop', DocketActivity);
