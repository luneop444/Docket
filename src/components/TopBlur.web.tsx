import { useEffect, useRef, type CSSProperties } from 'react';
import type { Animated } from 'react-native';
import { color } from '../theme/tokens';

/**
 * The blur under a kept page title, as iOS's top edge does (Edward, 6 Dec, iOS Settings: what
 * scrolls under the title is blurred, full at the top and easing off below the title's row).
 * Its own opacity follows `shown`: on a fading parent the browser would switch the blur off.
 */
export function TopBlur({ height, clearFrom, shown }: { height: number; clearFrom: number; shown: Animated.Value }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const set = ({ value }: { value: number }) => {
      if (el.current) el.current.style.opacity = String(value);
    };
    const id = shown.addListener(set);
    return () => shown.removeListener(id);
  }, [shown]);
  const mask = `linear-gradient(to bottom, black 0, black ${clearFrom}px, transparent ${height}px)`;
  const style: CSSProperties = {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height,
    zIndex: 4,
    pointerEvents: 'none',
    opacity: 0,
    backgroundColor: `color-mix(in srgb, ${color.canvas} ${SHADE * 100}%, transparent)`,
    WebkitBackdropFilter: `blur(${BLUR}px)`,
    backdropFilter: `blur(${BLUR}px)`,
    WebkitMaskImage: mask,
    maskImage: mask,
  };
  return <div ref={el} aria-hidden style={style} />;
}

/** Strong enough that text under the title can't be read through it (10 still could). */
const BLUR = 20;
/** A light shade of the page in the blur, as iOS's edge darkens a little too. */
const SHADE = 0.35;
