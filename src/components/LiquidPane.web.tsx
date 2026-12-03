import type { CSSProperties } from 'react';
import { BAR_TINT_GL, GLASS_RIM } from './glassLook';

/**
 * Glass over the whole screen, for Your times as it floats over Today (Edward, 3 Dec: "still
 * liquid glass, not flat"). The tab bar's tint and rims over the browser's own live blur.
 *
 * Frosted like the system's full-height sheets, not clear like the bar: a pane over the whole
 * page would otherwise show the figures under it through its own text. At 24 and 72% the big
 * amount still ghosted through on the iPhone (Edward's recording, 3 Dec), so 40 and 82%. The bar's bent-picture
 * glass was tried first: photographing and frosting the page cost about 0.6 s of main thread
 * each time it opened (3 Dec), and at this frost the bend at the screen's edge can't be seen.
 *
 * The blur only reaches what's behind it if no ancestor clips, fades or filters: Your times sets
 * its window and its fade on these [data-frost] layers themselves (see TimesEditor).
 */
const PANE_FROST = 40;
const TINT = `rgba(${Math.round(BAR_TINT_GL[0] * 255)},${Math.round(BAR_TINT_GL[1] * 255)},${Math.round(BAR_TINT_GL[2] * 255)},0.82)`;

export function LiquidPane(_: { radius?: number; build?: boolean }) {
  return (
    <div style={S.fill} aria-hidden>
      <div data-frost="1" style={{ ...S.fill, ...S.frost }} />
      <div data-frost="1" style={{ ...S.fill, boxShadow: GLASS_RIM }} />
    </div>
  );
}

const S: Record<string, CSSProperties> = {
  fill: { position: 'absolute', inset: 0, pointerEvents: 'none' },
  frost: {
    background: TINT,
    backdropFilter: `blur(${PANE_FROST}px) saturate(1.4)`,
    WebkitBackdropFilter: `blur(${PANE_FROST}px) saturate(1.4)`,
  },
};
