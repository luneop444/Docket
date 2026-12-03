import { useContext, useEffect, useRef, useState, type CSSProperties } from 'react';
import { createGlass, type Glass } from './glassGL';
import { BAR_TINT_GL, BEZEL, GLASS_CHROMA, GLASS_RIM, frostSlice, glassK, glassReach, mapData, scrollerUnder } from './glassLook';
import { pictureOf, sliceAt } from './pagePicture';
import { SPEC } from './glassPicture';
import { GlassTuneCtx } from './backdrop';

/**
 * The tab bar's liquid glass as a pane of any size, bending the page under it: for Your times,
 * which lifts off Today and floats over it (Edward, 3 Dec: "still liquid glass, not flat").
 * Same shader, tint, frost, colour split, highlight and rims as the bar; the rim bends across
 * the bar's own rim width, so a screen-sized pane stays a calm, flat middle with a glass edge.
 *
 * While it grows (its size changing) the CSS stand-in shows: the same tint and frost, flat. Once
 * it holds still the lens is drawn for its size and the bent page fades in over the stand-in.
 */
const RIM_H = 64;
const BEZEL_PX = BEZEL * 0.5 * RIM_H;
/**
 * Frost, in points. The bar's 1 suits a strip over the page's edge; a pane over the whole page
 * would show the figures under it through its own text, so it's frosted like the system's
 * full-height sheets: the page reads as light and shape, not words.
 */
const PANE_FROST = 22;
const STANDIN = `rgba(${Math.round(BAR_TINT_GL[0] * 255)},${Math.round(BAR_TINT_GL[1] * 255)},${Math.round(BAR_TINT_GL[2] * 255)},0.94)`;

export function LiquidPane({ radius = 0 }: { radius?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [live, setLive] = useState(false);
  const tune = useContext(GlassTuneCtx);

  // Its size once it stops changing: while the pane grows, only the stand-in shows.
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let t = 0;
    const ro = new ResizeObserver(() => {
      setLive(false);
      clearTimeout(t);
      t = window.setTimeout(() => setSize({ w: el.offsetWidth, h: el.offsetHeight }), 140);
    });
    ro.observe(el);
    return () => {
      clearTimeout(t);
      ro.disconnect();
    };
  }, []);

  useEffect(() => {
    const el = box.current, c = cv.current;
    if (!el || !c || !size || size.w < 2 || size.h < 2) return;
    const page = (scrollerUnder(el, el)?.firstElementChild as HTMLElement | null) ?? null;
    if (!page) return;
    const g: Glass | null = createGlass(c);
    if (!g) return;
    let gone = false;
    const scale = Math.min(2, window.devicePixelRatio || 1);
    const k = glassK(RIM_H);
    let tries = 0;
    let shot: { s: ReturnType<typeof sliceAt>; frosted: HTMLCanvasElement } | null = null;
    const draw = (p: Awaited<ReturnType<typeof pictureOf>>) => {
      if (gone || !p) return;
      const b = el.getBoundingClientRect(), cr = page.getBoundingClientRect();
      const z = p.width ? cr.width / p.width : 1;
      const reach = glassReach(RIM_H);
      // The page goes in first (frosted once): the glass is ready once it has maps and a page.
      if (!shot) {
        const sl = sliceAt(p, (b.top - cr.top) / z - reach, b.height / z + reach * 2);
        shot = { s: sl, frosted: frostSlice(sl, p.scale, PANE_FROST) };
        g.setPage(shot.frosted);
      }
      const s = shot.s;
      if (!g.ready()) {
        if (tries++ < 30) requestAnimationFrame(() => draw(p));
        return;
      }
      const at: [number, number] = [b.left, b.top], sz: [number, number] = [b.width, b.height];
      g.draw({
        pageOrigin: [cr.left, cr.top + s.top * z],
        pageSize: [p.width * z, s.height * z],
        barOrigin: at,
        barSize: sz,
        pillOrigin: at,
        pillSize: sz,
        outOrigin: at,
        outSize: sz,
        scale,
        barK: [k[0] * tune.bend, k[1] * tune.bend],
        lensK: [k[0] * tune.bend, k[1] * tune.bend],
        chroma: GLASS_CHROMA,
        spec: SPEC,
        barTint: BAR_TINT_GL,
        pillTint: [0, 0, 0, 0],
        isPill: false,
      });
      setLive(true);
    };
    void Promise.all([
      mapData(paneLens(size.w, size.h, radius), size.w, size.h, { x: 0, y: 0, w: size.w, h: size.h }, scale),
      pictureOf(page, null, 'page'),
    ]).then(([m, p]) => {
      if (gone) return;
      g.setMaps(m, m);
      requestAnimationFrame(() => draw(p));
    });
    return () => {
      gone = true;
      (c.getContext('webgl') as WebGLRenderingContext | null)?.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [size, radius, tune]);

  return (
    <div ref={box} style={S.fill} aria-hidden>
      {/* Stand-in while it grows: a clipped layer can't blur what's under it, so it's the tint at
          nearly full strength, and the frosted, bent page fades in once the pane holds still. */}
      <div style={{ ...S.fill, background: STANDIN }} />
      <canvas key={size ? `${size.w}x${size.h}` : 'none'} ref={cv} style={{ ...S.fill, width: '100%', height: '100%', opacity: live ? 1 : 0, transition: 'opacity 200ms ease-out' }} />
      <div style={{ ...S.fill, boxShadow: GLASS_RIM, borderRadius: radius }} />
    </div>
  );
}

/**
 * The lens for a w × h pane with corners of `r`: the capsule lens's falloff, measured from the
 * pane's own edge, across a rim the tab bar's width. The middle doesn't bend at all.
 */
function paneLens(w: number, h: number, r: number): Promise<string> {
  const W = Math.max(1, Math.round(w)), H = Math.max(1, Math.round(h));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  const B = BEZEL_PX;
  const R = Math.min(Math.max(r, B), W / 2, H / 2);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const px = x + 0.5, py = y + 0.5;
      const cx = Math.min(Math.max(px, R), W - R), cy = Math.min(Math.max(py, R), H - R);
      let dx = px - cx, dy = py - cy;
      let d = Math.hypot(dx, dy);
      let into: number;
      if (d > 0.001) into = R - d;
      else {
        const ds = [px, W - px, py, H - py];
        const k = ds.indexOf(Math.min(...ds));
        into = ds[k];
        dx = k === 0 ? -1 : k === 1 ? 1 : 0;
        dy = k === 2 ? -1 : k === 3 ? 1 : 0;
        d = 1;
      }
      const t = Math.max(0, 1 - Math.max(0, into) / B);
      const m = 0.9 * t * t;
      img.data[i] = Math.round(128 - (dx / d) * m * 127.5);
      img.data[i + 1] = Math.round(128 - (dy / d) * m * 127.5);
      img.data[i + 2] = Math.round(128 + 15 * Math.max(0, 1 - Math.max(0, into) / 3));
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return Promise.resolve(c.toDataURL());
}

const S: Record<string, CSSProperties> = {
  fill: { position: 'absolute', inset: 0, pointerEvents: 'none' },
};
