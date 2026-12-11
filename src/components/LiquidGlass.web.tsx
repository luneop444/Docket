import { createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createGlass, type Glass } from './glassGL';
import { SPEC } from './glassPicture';
import { BAR_TINT_GL, chromaTimes, frostSlice, GLASS_RIM, GLASS_STANDIN, glassK, glassReach, lensMap, mapData, rimWith, scrollerUnder } from './glassLook';
import { forget, isStale, onChangedInPlace, pictureLast, pictureNow, pictureOf, sliceAt, type PagePicture, type Slice } from './pagePicture';
import { MOVE_EVENT } from './contentMove';
import { BackdropCtx, GlassInkCtx, type GlassLook, type GlassTune, GlassTuneCtx, REPICTURE_EVENT, sceneShift } from './backdrop';
import { glassEdge, protoColor } from '../theme/tokens';

/**
 * The nav bar's liquid glass (TabBar.web.tsx) for small floating pills: the onboarding back
 * button and step dashes. Same renderer (glassGL.ts), same lens map 9-sliced onto each
 * capsule, same bend for its height, colour split, rim shading, tint, frost, edge, lift and
 * rims. The page they bend is one picture of the screen's content, shared with every other
 * glass on it (pagePicture.web.ts), taken once the screen settles; scrolling only moves the
 * glass over it, so nothing is pictured mid-scroll.
 */

interface Rec {
  /** Over the live camera: the shared frame it last uploaded, and when its tint was last measured. */
  cam?: { n: number; tintAt: number; cv: HTMLCanvasElement };
  el: HTMLDivElement;
  cv: HTMLCanvasElement;
  w: number;
  h: number;
  /** A rounded box's corner, when it isn't a capsule (a menu). */
  radius?: number;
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

/** The height glass bends as: its own for a capsule; for a rounded box, a capsule's of twice its corner. */
const bendH = (r: { h: number; radius?: number }) => (r.radius != null ? Math.min(r.h, r.radius * 2) : r.h);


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
    // Over the live camera: straight from the video, each new camera frame (liveFrame below).
    const vid = scene.current && el?.isConnected ? playingVideo(el) : null;
    if (vid && el) {
      const shot = camFrame(vid, el);
      if (shot) for (const r of recs.current) liveFrame(r, shot, scale, tune);
      return;
    }
    if (!p || !el || !el.isConnected) return;
    const cr = el.getBoundingClientRect();
    // The picture is in layout points; on screen the page may be scaled (the laptop's phone
    // frame). z turns screen points into the picture's.
    const z = p.width ? cr.width / p.width : 1;
    for (const r of recs.current) {
      const b = r.el.getBoundingClientRect();
      const reach = glassReach(bendH(r));
      const s = sliceAt(p, (b.top - cr.top) / z - reach, b.height / z + reach * 2);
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
      // Scale the picture with the page, or what the glass bends drifts off what's around it,
      // more the further from the top.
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
        // The bend is in layout points, the glass is drawn in on-screen ones: scaled with the page.
        barK: [glassK(bendH(r))[0] * tune.bend * z, glassK(bendH(r))[1] * tune.bend * z],
        lensK: [glassK(bendH(r))[0] * tune.bend * z, glassK(bendH(r))[1] * tune.bend * z],
        chroma: chromaTimes(tune.split),
        spec: SPEC,
        barTint: tune.adapt
          ? tintFor(r, s, p.scale, (b.left - cr.left) / z - sx, (b.top - cr.top) / z - s.top - sy, b.width / z, b.height / z, tune.adapt)
          : tune.tint == null
            ? BAR_TINT_GL
            : [...(tune.tintRgb ?? [BAR_TINT_GL[0], BAR_TINT_GL[1], BAR_TINT_GL[2]]), tune.tint] as [number, number, number, number],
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
    // Glass on a sheet bends the sheet, not the page under it (Edward, 7 Dec: the X in Send
    // claim bent the lime amount card behind the sheet). The sheet is pictured without this glass.
    const sheet = el?.closest<HTMLElement>('[data-glassbackdrop="1"]') ?? null;
    const c = (backdrop ? backdrop.current : null) ?? sheet ?? (el ? ((scrollerUnder(el, el)?.firstElementChild as HTMLElement | null) ?? null) : null);
    if (!c) return false;
    content.current = c;
    scene.current = !!backdrop && backdrop.current === c;
    // New glass shows the last picture of what's under it straight away, then the fresh one.
    if (!pic.current && !(backdrop && backdrop.current === c)) {
      const last = pictureLast(c);
      if (last) {
        pic.current = last;
        setLive(true);
        requestAnimationFrame(frame);
      }
    }
    void pictureOf(c, c === sheet ? el : null, backdrop && backdrop.current === c ? 'rest' : 'page').then((p) => {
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
    // At once: glass that appears (a toast) bends from its first frame, not 300ms in.
    go();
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

  // Over the live camera the glass follows it, frame for frame: it redraws when the camera has
  // a new frame (requestVideoFrameCallback), not on a timer of its own. A 30ms throttle on the
  // screen's frames gave uneven steps (33, 17, 33ms) against the camera's own 30 a second.
  useEffect(() => {
    if (!backdrop) return;
    let raf = 0;
    let vfc = 0;
    let vid: HTMLVideoElement | null = null;
    let gone = false;
    const onFrame = () => {
      if (gone) return;
      const c = content.current ?? backdrop.current;
      const v = c ? playingVideo(c) : null;
      if (c && v) {
        content.current = c;
        scene.current = true;
        setLive(true);
        frame();
      }
      watch();
    };
    const watch = () => {
      const c = content.current ?? backdrop.current;
      const v = c?.querySelector('video') ?? null;
      vid = v;
      if (v && 'requestVideoFrameCallback' in v) vfc = (v as VideoWithFrames).requestVideoFrameCallback(onFrame);
      else raf = requestAnimationFrame(onFrame);
    };
    watch();
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      if (vid && 'cancelVideoFrameCallback' in vid) (vid as VideoWithFrames).cancelVideoFrameCallback(vfc);
    };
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

  // And when it changes in place (same size, different content), once it's still again.
  useEffect(() => {
    const c = content.current;
    if (!c || scene.current) return;
    return onChangedInPlace(c, () => load());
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
      void mapData(lensMap(r.w, r.h, tune.bezel ?? undefined, r.radius), r.w, r.h, { x: 0, y: 0, w: r.w, h: r.h }, scale).then((m) => {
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
export function LiquidPill({
  w,
  h,
  on = true,
  pass = false,
  radius,
  children,
}: {
  w: number;
  h: number;
  on?: boolean;
  /** Taps go through it (a toast). */
  pass?: boolean;
  /** A rounded box's corner instead of a capsule's round ends (a menu). */
  radius?: number;
  children?: ReactNode;
}) {
  const group = useContext(Ctx);
  const el = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const add = group?.add;
  const tune = useContext(GlassTuneCtx);
  // Its appearance, when the screen adapts it: until measured, dark if it may be dark.
  const [dark, setDark] = useState(!!tune.adapt?.dark);
  useEffect(() => {
    if (!add || !el.current || !cv.current) return;
    return add({ el: el.current, cv: cv.current, w, h, radius, look: setDark });
  }, [add, w, h, radius]);
  const r = radius ?? h / 2;
  const look = tune.adapt ? (dark ? tune.adapt.dark : tune.adapt.light) : undefined;
  const tuned: CSSProperties = {
    ...(tune.tint == null
      ? null
      : { background: tune.tintRgb ? `rgba(${tune.tintRgb.map((v) => Math.round(v * 255)).join(',')},${tune.tint})` : dark ? `rgba(0,0,0,${tune.tint})` : `rgba(255,255,255,${tune.tint})` }),
    ...(tune.lift == null ? null : { boxShadow: `${glassEdge}, ${tune.lift}` }),
  };
  return (
    <div ref={el} style={{ ...S.pill, width: w, height: h, borderRadius: r, ...(pass ? { pointerEvents: 'none' } : null) }}>
      {/* The stand-in's backdrop blur only while the lens loads, as the tab bar does: under the live
          lens, iPhone Safari still drew it, and drew it cut off, so part of the Scan settlement
          pill showed the blurred glow behind it and part didn't (Edward, 6 Dec: a hard edge). */}
      <div style={{ ...S.glass, ...tuned, ...(group?.live ? NO_BACKDROP : null), borderRadius: r, opacity: on ? 1 : 0 }}>
        {/* A new size gets a new canvas: the old one's WebGL context was let go with its glass. */}
        <canvas key={`${w}x${h}`} ref={cv} aria-hidden style={{ ...S.cv, opacity: group?.live ? 1 : 0, ...(DEBUG ? { outline: '1px dashed #f0f' } : null) }} />
        {tune.shine ? <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', borderRadius: r, background: tune.shine }} /> : null}
        <div style={{ ...S.rim, ...(tune.rimShade == null ? null : { boxShadow: rimWith(tune.rimShade) }), ...(dark ? { boxShadow: RIM_DARK } : null), ...(tune.rim ? { boxShadow: tune.rim } : null), borderRadius: r }} />
      </div>
      {DEBUG ? <PillDebug cv={cv} w={w} h={h} live={!!group?.live} /> : null}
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

/** ?glass=debug (set once per tab, as the tab bar's readout): each pill outlines its canvas and says its sizes. */
const DEBUG = typeof window !== 'undefined' && (() => {
  try {
    if (new URLSearchParams(window.location.search).get('glass') === 'debug') sessionStorage.setItem('glass', 'debug');
    return sessionStorage.getItem('glass') === 'debug';
  } catch {
    return false;
  }
})();

/** For the hard edge on Edward's phone (6 Dec): the canvas's buffer against the pill it covers. */
function PillDebug({ cv, w, h, live }: { cv: React.RefObject<HTMLCanvasElement | null>; w: number; h: number; live: boolean }) {
  const [line, setLine] = useState('');
  useEffect(() => {
    const id = setInterval(() => {
      const c = cv.current;
      if (!c) return;
      const r = c.getBoundingClientRect();
      setLine(`buf ${c.width}x${c.height} · css ${Math.round(r.width)}x${Math.round(r.height)} · pill ${w}x${h} · dpr ${window.devicePixelRatio} · ${live ? 'live' : 'stand-in'}`);
    }, 500);
    return () => clearInterval(id);
  }, [cv, w, h, live]);
  return <div style={{ position: 'absolute', top: h + 2, left: 0, whiteSpace: 'nowrap', fontSize: 10, color: '#f0f', background: 'rgba(0,0,0,0.7)', pointerEvents: 'none', zIndex: 99 }}>{line}</div>;
}

const NO_BACKDROP: CSSProperties = { backdropFilter: 'none', WebkitBackdropFilter: 'none' };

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

type VideoWithFrames = HTMLVideoElement & {
  requestVideoFrameCallback(cb: () => void): number;
  cancelVideoFrameCallback(id: number): void;
};

/** The scene's camera frame, small and frosted by its size, shared by every glass over it. */
interface CamShot {
  cv: HTMLCanvasElement;
  /** Counts frames drawn, so each glass uploads a frame once. */
  n: number;
  /** The scene on screen, which the small frame covers. */
  rect: DOMRect;
}
const shots = new WeakMap<HTMLVideoElement, CamShot & { at: number }>();
/**
 * One pixel a point: the system's frost is 1pt (glassLook FROST), and drawn at a point a pixel
 * the GPU's upscale to the screen's 2 or 3 pixels a point softens it by about that. A sixth of
 * the size frosted the camera about 6pt, far more than any other glass in the app.
 */
const CAM_DOWN = 1;

/**
 * The camera's current frame, drawn once for all the glass over it: the whole scene at a sixth
 * of its size, with the scrim the scene has outside the frame. One small draw per camera frame
 * instead of one per pill, on a canvas the GPU keeps (no read-back each frame: reading a 1080p
 * frame back for every pill was what an iPhone couldn't keep up with).
 */
function camFrame(v: HTMLVideoElement, scene: HTMLElement): CamShot | null {
  const now = performance.now();
  const had = shots.get(v);
  // Already drawn this camera frame by another glass on the scene.
  if (had && now - had.at < 8) return had;
  const rect = scene.getBoundingClientRect();
  if (!rect.width || !rect.height || !v.videoWidth) return null;
  const cw = Math.max(8, Math.round(rect.width / CAM_DOWN)), ch = Math.max(8, Math.round(rect.height / CAM_DOWN));
  const shot = had ?? { cv: document.createElement('canvas'), n: 0, rect, at: 0 };
  if (shot.cv.width !== cw || shot.cv.height !== ch) {
    shot.cv.width = cw;
    shot.cv.height = ch;
  }
  const g = shot.cv.getContext('2d');
  if (!g) return null;
  const vr = v.getBoundingClientRect();
  const k = Math.max(vr.width / v.videoWidth, vr.height / v.videoHeight);
  const iw = v.videoWidth * k, ih = v.videoHeight * k;
  const to = cw / rect.width;
  g.fillStyle = '#000';
  g.fillRect(0, 0, cw, ch);
  try {
    g.drawImage(v, (vr.left + (vr.width - iw) / 2 - rect.left) * to, (vr.top + (vr.height - ih) / 2 - rect.top) * to, iw * to, ih * to);
  } catch {
    return null;
  }
  g.fillStyle = protoColor.scrim;
  g.fillRect(0, 0, cw, ch);
  shot.rect = rect;
  shot.n++;
  shot.at = now;
  shots.set(v, shot);
  return shot;
}

/** One glass over the live camera: the shared small frame, uploaded once per frame, then drawn. */
function liveFrame(r: Rec, shot: CamShot, scale: number, tune: GlassTune) {
  const b = r.el.getBoundingClientRect();
  if (!b.width || !b.height) return;
  const sr = shot.rect;
  const to = shot.cv.width / sr.width;
  // Only the part under this glass (and the edge its rim reads) is uploaded: the whole frame at
  // a pixel a point, six times a frame, would be most of what the phone uploads.
  const reach = glassReach(bendH(r));
  const R = { x: b.left - reach, y: b.top - reach, w: b.width + reach * 2, h: b.height + reach * 2 };
  if (!r.cam) r.cam = { n: -1, tintAt: 0, cv: document.createElement('canvas') };
  if (r.cam.n !== shot.n) {
    const cv = r.cam.cv;
    const cw = Math.max(1, Math.round(R.w * to)), ch = Math.max(1, Math.round(R.h * to));
    if (cv.width !== cw || cv.height !== ch) {
      cv.width = cw;
      cv.height = ch;
    }
    const g = cv.getContext('2d');
    if (!g) return;
    g.fillStyle = '#000';
    g.fillRect(0, 0, cw, ch);
    g.drawImage(shot.cv, (sr.left - R.x) * to, (sr.top - R.y) * to);
    r.g.setPage(cv);
    r.cam.n = shot.n;
    r.slice = null;
  }
  // The tint follows what the camera sees, measured a few times a second, not every frame.
  const now = performance.now();
  if (r.tint && now - r.cam.tintAt > 400) {
    r.tint.at = '';
    r.cam.tintAt = now;
  }
  if (!r.g.ready()) return;
  const at: [number, number] = [b.left, b.top], size: [number, number] = [b.width, b.height];
  const whole: Slice = { top: 0, height: sr.height, canvas: shot.cv };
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
    barK: [glassK(bendH(r))[0] * tune.bend, glassK(bendH(r))[1] * tune.bend],
    lensK: [glassK(bendH(r))[0] * tune.bend, glassK(bendH(r))[1] * tune.bend],
    chroma: chromaTimes(tune.split),
    spec: SPEC,
    barTint: tune.adapt
      ? tintFor(r, whole, to, b.left - sr.left, b.top - sr.top, b.width, b.height, tune.adapt)
      : tune.tint == null
        ? BAR_TINT_GL
        : [...(tune.tintRgb ?? [BAR_TINT_GL[0], BAR_TINT_GL[1], BAR_TINT_GL[2]]), tune.tint] as [number, number, number, number],
    pillTint: [0, 0, 0, 0],
    isPill: false,
  });
}
