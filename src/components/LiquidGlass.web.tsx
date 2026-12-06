import { createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createGlass, type Glass } from './glassGL';
import { SPEC } from './glassPicture';
import { BAR_TINT_GL, chromaTimes, frostSlice, GLASS_RIM, GLASS_STANDIN, glassK, glassReach, lensMap, mapData, rimWith, scrollerUnder } from './glassLook';
import { forget, isStale, pictureNow, pictureOf, sliceAt, type PagePicture, type Slice } from './pagePicture';
import { MOVE_EVENT } from './contentMove';
import { BackdropCtx, GlassInkCtx, type GlassLook, type GlassTune, GlassTuneCtx, REPICTURE_EVENT, sceneShift } from './backdrop';
import { protoColor } from '../theme/tokens';

/**
 * The nav bar's liquid glass (TabBar.web.tsx) for small floating pills: the onboarding back
 * button and step dashes. Same renderer (glassGL.ts), same lens map 9-sliced onto each
 * capsule, same bend for its height, colour split, rim shading, tint, frost, edge, lift and
 * rims. The page they bend is one picture of the screen's content, shared with every other
 * glass on it (pagePicture.web.ts), taken once the screen settles; scrolling only moves the
 * glass over it, so nothing is pictured mid-scroll.
 */

interface Rec {
  /** Over the live camera: the small frame of the video under this glass, and when its tint was last measured. */
  cam?: { cv: HTMLCanvasElement; tintAt: number };
  el: HTMLDivElement;
  cv: HTMLCanvasElement;
  w: number;
  h: number;
  g: Glass;
  /** The slice this glass has loaded, so a new one is only uploaded when it moves to another. */
  slice: Slice | null;
  /** Its own tint and appearance, when the screen adapts it, and where that was measured. */
  tint?: { at: string; t: number; dark: boolean };
  /** Tells its pill which appearance it took, so the label can follow. */
  look?: (dark: boolean) => void;
}

interface Group {
  add(r: Omit<Rec, 'g' | 'slice'>): () => void;
  live: boolean;
}

const Ctx = createContext<Group | null>(null);


/** Repicture asks already acted on, so the glass sharing a scene takes one picture between them. */
const asked = new WeakSet<Event>();

export function LiquidGroup({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const recs = useRef(new Set<Rec>());
  const pic = useRef<PagePicture | null>(null);
  const content = useRef<HTMLElement | null>(null);
  const scene = useRef(false);
  const [live, setLive] = useState(false);
  const scale = typeof window === 'undefined' ? 1 : Math.min(2, window.devicePixelRatio || 1);
  const tune = useContext(GlassTuneCtx);

  const frame = useCallback(() => {
    const p = pic.current, el = content.current;
    // Over the live camera: straight from the video, every frame (liveFrame below).
    const vid = scene.current && el?.isConnected ? playingVideo(el) : null;
    if (vid) {
      for (const r of recs.current) liveFrame(r, vid, scale, tune);
      return;
    }
    if (!p || !el || !el.isConnected) return;
    const cr = el.getBoundingClientRect();
    for (const r of recs.current) {
      const b = r.el.getBoundingClientRect();
      const reach = glassReach(r.h);
      const s = sliceAt(p, b.top - cr.top - reach, b.height + reach * 2);
      if (s !== r.slice) {
        r.g.setPage(frostSlice(s, p.scale, tune.frost ?? undefined));
        r.slice = s;
        // A new picture: measure the tint again (keeping the appearance, for the switch's margin).
        if (r.tint) r.tint.at = '';
      }
      if (!r.g.ready()) continue;
      const at: [number, number] = [b.left, b.top], size: [number, number] = [b.width, b.height];
      // Over a scene, its picture is at rest; slide it to where the scene is now.
      const sx = scene.current ? sceneShift.x : 0, sy = scene.current ? sceneShift.y : 0;
      // The picture is in layout points; on screen the page may be scaled (the laptop's phone
      // frame shows it at about 97%). Scale the picture with it, or what the glass bends drifts
      // off what's around it, more the further from the top.
      const z = p.width ? cr.width / p.width : 1;
      r.g.draw({
        pageOrigin: [cr.left + sx * z, cr.top + (s.top + sy) * z],
        pageSize: [p.width * z, s.height * z],
        barOrigin: at,
        barSize: size,
        pillOrigin: at,
        pillSize: size,
        outOrigin: at,
        outSize: size,
        scale,
        barK: [glassK(r.h)[0] * tune.bend, glassK(r.h)[1] * tune.bend],
        lensK: [glassK(r.h)[0] * tune.bend, glassK(r.h)[1] * tune.bend],
        chroma: chromaTimes(tune.split),
        spec: SPEC,
        barTint: tune.adapt
          ? tintFor(r, s, p.scale, (b.left - cr.left) / z - sx, (b.top - cr.top) / z - s.top - sy, b.width / z, b.height / z, tune.adapt)
          : tune.tint == null
            ? BAR_TINT_GL
            : [BAR_TINT_GL[0], BAR_TINT_GL[1], BAR_TINT_GL[2], tune.tint],
        pillTint: [0, 0, 0, 0],
        isPill: false,
      });
    }
  }, [scale, tune]);

  // Find the content under the group and get its picture (taken once the screen settles).
  // Over a photo (the scanner), the glass bends the photo; otherwise the page scrolling under it.
  const backdrop = useContext(BackdropCtx);
  const load = useCallback(() => {
    const el = root.current;
    const c = (backdrop ? backdrop.current : null) ?? (el ? ((scrollerUnder(el, el)?.firstElementChild as HTMLElement | null) ?? null) : null);
    if (!c) return false;
    content.current = c;
    scene.current = !!backdrop && backdrop.current === c;
    void pictureOf(c, null, backdrop && backdrop.current === c ? 'rest' : 'page').then((p) => {
      if (!p || p.el !== content.current) return;
      pic.current = p;
      for (const r of recs.current) r.slice = null;
      setLive(true);
      requestAnimationFrame(frame);
    });
    return true;
  }, [frame, backdrop]);

  useEffect(() => {
    let tries = 0;
    let t = 0;
    const go = () => {
      if (!load() && tries++ < 8) t = window.setTimeout(go, 300);
    };
    t = window.setTimeout(go, 300);
    return () => clearTimeout(t);
  }, [load]);

  // A new picture when the backdrop has moved and settled (backdrop.ts); the old one stays
  // until it's in.
  useEffect(() => {
    if (!backdrop) return;
    const again = (e: Event) => {
      const c = content.current;
      if (c) {
        // One new picture per ask, shared by every glass on the scene: each one forgetting it in
        // turn made one picture per pill, seven at a time, which an iPhone couldn't keep up with
        // over the live camera, so the pills stayed on their first, black picture (Edward, 5 Dec).
        if (asked.has(e)) return void load();
        // The last one isn't in yet: skip this ask rather than pile up behind it.
        if (!isStale(c) && !pictureNow(c)) return;
        asked.add(e);
        forget(c);
      }
      load();
    };
    document.addEventListener(REPICTURE_EVENT, again);
    return () => document.removeEventListener(REPICTURE_EVENT, again);
  }, [backdrop, load]);

  // Over the live camera, the glass follows it every frame (about 30 a second), from the video
  // itself: re-picturing the whole scene and frosting it on the CPU took most of a second on an
  // iPhone, so the pills updated in slow steps (Edward, 5 Dec).
  useEffect(() => {
    if (!backdrop) return;
    let raf = 0;
    let last = 0;
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      if (t - last < 30) return;
      last = t;
      const c = content.current ?? backdrop.current;
      if (!c || !playingVideo(c)) return;
      content.current = c;
      scene.current = true;
      setLive(true);
      frame();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [backdrop, frame]);

  // A new picture when the content changes size; the old one stays until it's in.
  useEffect(() => {
    const c = content.current;
    if (!c || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (isStale(c)) load();
    });
    ro.observe(c);
    return () => ro.disconnect();
  }, [live, load]);

  // Every scroll and resize: draw where things are now. Nothing is pictured here.
  useEffect(() => {
    let raf = 0;
    const kick = () => {
      if (!raf)
        raf = requestAnimationFrame(() => {
          raf = 0;
          frame();
        });
    };
    document.addEventListener('scroll', kick, { capture: true, passive: true });
    document.addEventListener(MOVE_EVENT, kick);
    window.addEventListener('resize', kick);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('scroll', kick, { capture: true });
      document.removeEventListener(MOVE_EVENT, kick);
      window.removeEventListener('resize', kick);
    };
  }, [frame]);

  const [group] = useState<Omit<Group, 'live'>>(() => ({
    add(r) {
      const g = createGlass(r.cv);
      if (!g) return () => {};
      const rec: Rec = { ...r, g, slice: null };
      recs.current.add(rec);
      void mapData(lensMap(r.w, r.h, tune.bezel ?? undefined), r.w, r.h, { x: 0, y: 0, w: r.w, h: r.h }, scale).then((m) => {
        g.setMaps(m, m);
        requestAnimationFrame(() => frame());
      });
      return () => {
        recs.current.delete(rec);
        (r.cv.getContext('webgl') as WebGLRenderingContext | null)?.getExtension('WEBGL_lose_context')?.loseContext();
      };
    },
  }));

  return (
    <Ctx.Provider value={{ ...group, live }}>
      <div ref={root} style={S.group}>
        {children}
      </div>
    </Ctx.Provider>
  );
}

/**
 * One capsule of the nav bar's glass, w × h, with its content on top. `on` false: no glass at
 * all, only the content (nothing is under it to set it apart from); it fades in when on.
 */
export function LiquidPill({ w, h, on = true, pass = false, children }: { w: number; h: number; on?: boolean; /** Taps go through it (a toast). */ pass?: boolean; children?: ReactNode }) {
  const group = useContext(Ctx);
  const el = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const add = group?.add;
  const tune = useContext(GlassTuneCtx);
  // Its appearance, when the screen adapts it: until measured, dark if it may be dark.
  const [dark, setDark] = useState(!!tune.adapt?.dark);
  useEffect(() => {
    if (!add || !el.current || !cv.current) return;
    return add({ el: el.current, cv: cv.current, w, h, look: setDark });
  }, [add, w, h]);
  const r = h / 2;
  const look = tune.adapt ? (dark ? tune.adapt.dark : tune.adapt.light) : undefined;
  const tuned: CSSProperties = {
    ...(tune.tint == null ? null : { background: dark ? `rgba(0,0,0,${tune.tint})` : `rgba(255,255,255,${tune.tint})` }),
    ...(tune.lift == null ? null : { boxShadow: `0 0 0 0.5px rgba(0,0,0,0.10), ${tune.lift}` }),
  };
  return (
    <div ref={el} style={{ ...S.pill, width: w, height: h, borderRadius: r, ...(pass ? { pointerEvents: 'none' } : null) }}>
      <div style={{ ...S.glass, ...tuned, borderRadius: r, opacity: on ? 1 : 0 }}>
        {/* A new size gets a new canvas: the old one's WebGL context was let go with its glass. */}
        <canvas key={`${w}x${h}`} ref={cv} aria-hidden style={{ ...S.cv, opacity: group?.live ? 1 : 0 }} />
        <div style={{ ...S.rim, ...(tune.rimShade == null ? null : { boxShadow: rimWith(tune.rimShade) }), ...(dark ? { boxShadow: RIM_DARK } : null), borderRadius: r }} />
      </div>
      <div style={S.content}>{look ? <GlassInkCtx.Provider value={{ look: dark ? 'dark' : 'light', ink: look.ink }}>{children}</GlassInkCtx.Provider> : children}</div>
    </div>
  );
}

/**
 * The rim in the dark appearance. The system's rim (a 45% white line round the edge, a 95% one
 * along the top) is a few shades over white glass, almost nothing; drawn over dark glass the
 * same white is a bright outline. So dark glass gets the same small step in light, not the
 * same white: about 10% round the edge, 25% along the top.
 */
const RIM_DARK = 'inset 0 1px 0 rgba(255,255,255,0.25), inset 0 0 0 1px rgba(255,255,255,0.10)';

const S: Record<string, CSSProperties> = {
  group: { position: 'relative', display: 'flex', flexDirection: 'row', alignItems: 'center', pointerEvents: 'none' },
  pill: { position: 'relative', pointerEvents: 'auto', flexShrink: 0 },
  // The glass as one layer, so it can fade in and out whole: stand-in, lens, rims.
  glass: { position: 'absolute', inset: 0, overflow: 'hidden', transition: 'opacity 180ms ease-out', pointerEvents: 'none', ...GLASS_STANDIN },
  cv: { position: 'absolute', inset: 0, width: '100%', height: '100%', transition: 'opacity 120ms', pointerEvents: 'none' },
  rim: { position: 'absolute', inset: 0, pointerEvents: 'none', boxShadow: GLASS_RIM },
  content: { position: 'relative', width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' },
};

/** Relative luminance of an sRGB grey or colour, 0 to 1. */
const lin = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
};
const lumOf = (r: number, g: number, b: number) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const hexLum = (hex: string) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return lumOf((n >> 16) & 255, (n >> 8) & 255, n & 255);
};
const probe = typeof document === 'undefined' ? null : document.createElement('canvas');

/**
 * This glass's tint, from the picture under it. For each appearance it may take: light (white
 * over the backdrop, dark ink) needs enough white to lift the darkest tenth of the backdrop to
 * 4.5:1 against its ink; dark (black over the backdrop, light ink) needs enough black to bring
 * the brightest tenth down to 4.5:1 (a label can sit anywhere on the glass). It takes the one
 * that needs less: the clearest glass that keeps the label readable. Once it has an
 * appearance it keeps it unless the other is clearer by 0.1, so a backdrop near the line
 * doesn't make it flicker. The shader mixes in sRGB: light out = t·255 + (1 − t)·bg, dark
 * out = (1 − t)·bg. Measured again only when the glass sits over a different part of the
 * picture; tells its pill when the appearance changes.
 */
function tintFor(r: Rec, s: Slice, scale: number, x: number, y: number, w: number, h: number, a: { light?: GlassLook; dark?: GlassLook }): [number, number, number, number] {
  const at = `${s.canvas.width}:${s.top}:${Math.round(x / 4)}:${Math.round(y / 4)}:${Math.round(w)}`;
  if (!r.tint || r.tint.at !== at) {
    const was = r.tint?.dark;
    let t = (a.dark ?? a.light)!.max, dark = !!a.dark && !a.light;
    const g = probe?.getContext('2d', { willReadFrequently: true });
    if (probe && g) {
      const PW = 32, PH = 12;
      probe.width = PW;
      probe.height = PH;
      g.drawImage(s.canvas, x * scale, y * scale, w * scale, h * scale, 0, 0, PW, PH);
      const d = g.getImageData(0, 0, PW, PH).data;
      const L: number[] = [];
      for (let i = 0; i < d.length; i += 4) L.push(lumOf(d[i], d[i + 1], d[i + 2]));
      L.sort((m, n) => m - n);
      const toS = (l: number) => 255 * (l <= 0.0031308 ? 12.92 * l : 1.055 * Math.pow(l, 1 / 2.4) - 0.055);
      const clamp = (v: number, k: GlassLook) => Math.min(k.max, Math.max(k.min, v));
      let tl = Infinity, td = Infinity;
      if (a.light) {
        const bg = toS(L[Math.floor(L.length * 0.1)]), goal = toS(4.5 * (hexLum(a.light.ink) + 0.05) - 0.05);
        tl = clamp(bg >= goal ? 0 : (goal - bg) / (255 - bg), a.light);
      }
      if (a.dark) {
        const bg = toS(L[Math.floor(L.length * 0.9)]), goal = toS((hexLum(a.dark.ink) + 0.05) / 4.5 - 0.05);
        td = clamp(bg <= goal ? 0 : 1 - goal / bg, a.dark);
      }
      dark = was === undefined ? td < tl : was ? !(tl < td - 0.1) : td < tl - 0.1;
      t = dark ? td : tl;
    }
    r.tint = { at, t, dark };
    if (was !== dark) r.look?.(dark);
  }
  const { t, dark } = r.tint;
  return dark ? [0, 0, 0, t] : [BAR_TINT_GL[0], BAR_TINT_GL[1], BAR_TINT_GL[2], t];
}

/** A camera video playing inside the scene, if there is one (the scanner on the web). */
function playingVideo(el: HTMLElement): HTMLVideoElement | null {
  const v = el.querySelector('video');
  return v && v.videoWidth > 0 && !v.paused ? v : null;
}

/**
 * One glass over the live camera, this frame: the video under it (and the edge its rim reads)
 * drawn small, so the GPU's upscale frosts it, then the scrim the scene has outside the frame.
 * A sixth of the size is about the frost the scene's picture had.
 */
function liveFrame(r: Rec, v: HTMLVideoElement, scale: number, tune: GlassTune) {
  const b = r.el.getBoundingClientRect();
  if (!b.width || !b.height) return;
  const reach = glassReach(r.h);
  const R = { x: b.left - reach, y: b.top - reach, w: b.width + reach * 2, h: b.height + reach * 2 };
  const DOWN = 6;
  const cw = Math.max(4, Math.round(R.w / DOWN)), ch = Math.max(4, Math.round(R.h / DOWN));
  if (!r.cam) r.cam = { cv: document.createElement('canvas'), tintAt: 0 };
  const cv = r.cam.cv;
  if (cv.width !== cw || cv.height !== ch) {
    cv.width = cw;
    cv.height = ch;
  }
  const g = cv.getContext('2d', { willReadFrequently: true });
  if (!g) return;
  // Where the video's image is on screen (object-fit: cover), in this small canvas's units.
  const vr = v.getBoundingClientRect();
  const k = Math.max(vr.width / v.videoWidth, vr.height / v.videoHeight);
  const iw = v.videoWidth * k, ih = v.videoHeight * k;
  const ox = vr.left + (vr.width - iw) / 2, oy = vr.top + (vr.height - ih) / 2;
  const to = cw / R.w;
  g.fillStyle = '#000';
  g.fillRect(0, 0, cw, ch);
  try {
    g.drawImage(v, (ox - R.x) * to, (oy - R.y) * to, iw * to, ih * to);
  } catch {
    return;
  }
  g.fillStyle = protoColor.scrim;
  g.fillRect(0, 0, cw, ch);
  r.g.setPage(cv);
  r.slice = null;
  // The tint follows what the camera sees, measured a few times a second, not every frame.
  const now = performance.now();
  if (r.tint && now - r.cam.tintAt > 400) {
    r.tint.at = '';
    r.cam.tintAt = now;
  }
  if (!r.g.ready()) return;
  const at: [number, number] = [b.left, b.top], size: [number, number] = [b.width, b.height];
  const fake: Slice = { top: 0, height: R.h, canvas: cv };
  r.g.draw({
    pageOrigin: [R.x, R.y],
    pageSize: [R.w, R.h],
    barOrigin: at,
    barSize: size,
    pillOrigin: at,
    pillSize: size,
    outOrigin: at,
    outSize: size,
    scale,
    barK: [glassK(r.h)[0] * tune.bend, glassK(r.h)[1] * tune.bend],
    lensK: [glassK(r.h)[0] * tune.bend, glassK(r.h)[1] * tune.bend],
    chroma: chromaTimes(tune.split),
    spec: SPEC,
    barTint: tune.adapt
      ? tintFor(r, fake, to, reach, reach, b.width, b.height, tune.adapt)
      : tune.tint == null
        ? BAR_TINT_GL
        : [BAR_TINT_GL[0], BAR_TINT_GL[1], BAR_TINT_GL[2], tune.tint],
    pillTint: [0, 0, 0, 0],
    isPill: false,
  });
}
