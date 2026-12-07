import type { CSSProperties } from 'react';
import { BAR_TINT_GL, GLASS_RIM } from './glassLook';

/**
 * Glass over the whole screen, for Your times as it floats over Today (Edward, 3 Dec: "still
 * liquid glass, not flat"). The tab bar's tint and rims over the browser's own live blur.
 *
 * Frosted like the system's full-height sheets, not clear like the bar: a pane over the whole
 * page would otherwise show the figures under it through its own text. At 24 and 72% the big
 * amount ghosted through on the iPhone (Edward's recording, 3 Dec): that was the frost fading in,
 * which Your times no longer does, so it can be lighter and read as glass: 30 and 60%. The bar's bent-picture
 * glass was tried first: photographing and frosting the page cost about 0.6 s of main thread
 * each time it opened (3 Dec), and at this frost the bend at the screen's edge can't be seen.
 *
 * The blur only reaches what's behind it if no ancestor clips, fades or filters: Your times sets
 * its window and its fade on these [data-frost] layers themselves (see TimesEditor).
 */
const PANE_FROST = 30;
const TINT = `rgba(${Math.round(BAR_TINT_GL[0] * 255)},${Math.round(BAR_TINT_GL[1] * 255)},${Math.round(BAR_TINT_GL[2] * 255)},0.6)`;

export function LiquidPane({
  radius = 0,
  rim = true,
  tint,
  frost = PANE_FROST,
  clip,
}: {
  radius?: number;
  build?: boolean;
  /** False when the parent draws the rims (a pane that changes shape). */
  rim?: boolean;
  /** A denser tint than the pane's own, for glass text must read on over anything (a menu). */
  tint?: string;
  frost?: number;
  /**
   * A CSS clip-path for the frost itself. On a parent it would switch the blur off (a clip makes
   * the parent the edge of what the blur can see), so a shaped pane clips the frost here.
   */
  clip?: string;
}) {
  return (
    <div style={S.fill} aria-hidden>
      <div
        data-frost="1"
        style={{ ...S.fill, ...S.frost, ...(tint ? { background: tint } : null), backdropFilter: `blur(${frost}px) saturate(1.8)`, WebkitBackdropFilter: `blur(${frost}px) saturate(1.8)`, borderRadius: radius, ...(clip ? { clipPath: clip, WebkitClipPath: clip } : null) }}
      />
      {/* The rim, and light along the top edge as glass catches it. */}
      {rim ? <div data-frost="1" style={{ ...S.fill, borderRadius: radius, boxShadow: `${GLASS_RIM}, inset 0 1px 0 rgba(255,255,255,0.32), inset 0 0 0 0.5px rgba(255,255,255,0.18)` }} /> : null}
    </div>
  );
}

/** The pane's rims, for a parent that draws them itself. */
export const PANE_RIM = `${GLASS_RIM}, inset 0 1px 0 rgba(255,255,255,0.32), inset 0 0 0 0.5px rgba(255,255,255,0.18)`;

const S: Record<string, CSSProperties> = {
  fill: { position: 'absolute', inset: 0, pointerEvents: 'none' },
  frost: {
    background: TINT,
    backdropFilter: `blur(${PANE_FROST}px) saturate(1.8)`,
    WebkitBackdropFilter: `blur(${PANE_FROST}px) saturate(1.8)`,
  },
};
