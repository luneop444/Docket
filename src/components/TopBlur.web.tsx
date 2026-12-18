import { useEffect, useRef, type CSSProperties } from 'react';
import type { Animated } from 'react-native';
import { color } from '../theme/tokens';

/**
 * The top edge under a kept page title, as iOS's (Edward, 6 Dec, iOS Settings): what scrolls up
 * gets more blurred and darker the higher it goes, with no line where it starts.
 *
 * One blur faded out by a mask showed its edge (Edward's iPhone, 6 Dec): where the mask ran out, a
 * fully blurred band met sharp content. So the blur is a stack, each layer stronger and ending
 * higher, each easing in over its own band (the usual way to build a progressive blur on the
 * web): the blur grows smoothly from none at the bottom to the strongest under the status bar.
 * Over it, a shade of the page, nearly solid under the status bar, about half at the title's
 * middle, gone at the bottom.
 *
 * Each layer's own opacity follows `shown`: on a fading parent the browser switches blur off.
 * Without `shown` it is always on (the watch, whose title never leaves). `tint` is the colour the
 * shade fades from: the page's canvas, or the watch's black.
 */
export function TopBlur({
  height,
  statusBottom,
  titleMiddle,
  shown,
  tint = color.canvas,
}: {
  height: number;
  statusBottom: number;
  titleMiddle: number;
  shown?: Animated.Value;
  tint?: string;
}) {
  const els = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    const set = ({ value }: { value: number }) => {
      for (const el of els.current) if (el) el.style.opacity = String(value);
    };
    if (!shown) return;
    const id = shown.addListener(set);
    return () => shown.removeListener(id);
  }, [shown]);
  const base: CSSProperties = { position: 'absolute', top: 0, left: 0, right: 0, height, zIndex: 4, pointerEvents: 'none', opacity: shown ? 0 : 1 };
  const shade = (a: number) => `color-mix(in srgb, ${tint} ${Math.round(a * 100)}%, transparent)`;
  return (
    <>
      {LAYERS.map(([blur, solidTo, clearAt], i) => {
        const mask = `linear-gradient(to bottom, black 0, black ${solidTo * height}px, transparent ${clearAt * height}px)`;
        return (
          <div
            key={blur}
            ref={(el) => {
              els.current[i] = el;
            }}
            aria-hidden
            style={{ ...base, WebkitBackdropFilter: `blur(${blur}px)`, backdropFilter: `blur(${blur}px)`, WebkitMaskImage: mask, maskImage: mask }}
          />
        );
      })}
      <div
        ref={(el) => {
          els.current[LAYERS.length] = el;
        }}
        aria-hidden
        style={{
          ...base,
          background: `linear-gradient(to bottom, ${shade(0.92)} 0, ${shade(0.85)} ${statusBottom}px, ${shade(0.5)} ${titleMiddle}px, ${shade(0)} ${height}px)`,
        }}
      />
    </>
  );
}

/**
 * [blur px, fully on above (share of the height), gone by]: each stronger layer ends higher, and
 * the bands overlap, so the blur grows without a step.
 */
const LAYERS: [number, number, number][] = [
  [2, 0.55, 1],
  [4, 0.45, 0.85],
  [8, 0.35, 0.7],
  [16, 0.25, 0.55],
];
