/**
 * Web only (imported by the .web glass files). One picture of a screen's content for every glass on it (the onboarding pills, the A–Z
 * bubble). Liquid glass bends what's behind it, so it needs the page as an image
 * (html2canvas). Taking that picture stalls the page (about 0.15 to 0.25 s for a band, measured
 * on Pick company), so it is taken once, whole, when the screen has settled and nothing is
 * scrolling, then cut into overlapping slices the graphics chip accepts. Scrolling then only
 * moves the glass over slices it already has: nothing is pictured mid-scroll.
 *
 * Taken again only when the content changes size (a search filters the list, a section
 * opens). Changes that keep the size (a tile turning lime) are not re-pictured: the glass
 * frosts what's behind it, and a running clock would otherwise re-picture every second.
 */
import { color, protoColor } from '../theme/tokens';
import { MOVE_EVENT } from './contentMove';
import type { GlowSpec } from './EdgeLight';

type Html2Canvas = (el: HTMLElement, o: Record<string, unknown>) => Promise<HTMLCanvasElement>;

export interface Slice {
  /** Where the slice starts and how tall it is, in points down the content. */
  top: number;
  height: number;
  /** The slice at `scale` device px per point, not frosted (each glass frosts its own). */
  canvas: HTMLCanvasElement;
}

export interface PagePicture {
  el: HTMLElement;
  scale: number;
  width: number;
  slices: Slice[];
}

/** Safari's largest canvas, in pixels (16,777,216), less a margin. */
const MAX_AREA = 16_000_000;
/** Each slice overlaps the next by this much, so any glass up to OVERLAP tall, rim reads included, fits in one. */
export const OVERLAP = 480;

let maxTex = 0;
function maxTexture(): number {
  if (maxTex) return maxTex;
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    maxTex = gl ? (gl.getParameter(gl.MAX_TEXTURE_SIZE) as number) : 4096;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    maxTex = 4096;
  }
  return maxTex;
}

const cache = new WeakMap<HTMLElement, { key: string; job: Promise<PagePicture | null>; done?: PagePicture | null }>();
let lastScroll = 0;
/** Until when a page is sliding in or out (AppStack): no picture is taken before then. */
let movingUntil = 0;
/**
 * A page push or pop has started (`ms`: the longest it can take) or ended (0). A picture of the
 * page is a long task on the main thread; taken mid-push it stalled the slide for 100ms or more
 * (Edward, 5 Dec: "the sliding animations between pages are clunky").
 */
export function pagesMoving(ms: number) {
  movingUntil = performance.now() + ms;
}
/** Something else is animating for `ms` (the timeline): hold pictures at least that long. */
export function holdPicturesFor(ms: number) {
  movingUntil = Math.max(movingUntil, performance.now() + ms);
}
if (typeof window !== 'undefined') {
  document.addEventListener('scroll', () => (lastScroll = performance.now()), { capture: true, passive: true });
  document.addEventListener(MOVE_EVENT, () => (lastScroll = performance.now()));
}

/** For the ?glass=debug readout: ms since the last scroll or move, and ms till pages stop moving. */
export const pictureWait = () => ({ quiet: Math.round(performance.now() - lastScroll), moving: Math.max(0, Math.round(movingUntil - performance.now())) });
/** Why the last picture failed, for the ?glass=debug readout ('' when it didn't). */
let lastFailure = '';
export const pictureFailure = () => lastFailure;
/** Frees canvases now (Safari holds their memory until collected otherwise). */
/** What the last picture had to leave out to stay readable (debug). */
let leftOut = 'nothing';
export const pictureLeftOut = () => leftOut;

/** Whether the page can read a canvas back (it can't once it's tainted). */
function readable(c: HTMLCanvasElement): boolean {
  try {
    c.getContext('2d')?.getImageData(0, 0, 1, 1);
    return true;
  } catch {
    return false;
  }
}

function release(cs: HTMLCanvasElement[]) {
  for (const c of cs) {
    c.width = 0;
    c.height = 0;
  }
}

const keyOf = (el: HTMLElement) => `${el.scrollHeight}x${el.clientWidth}`;

/** Resolves once nothing has scrolled for a moment and the browser is idle. */
function settled(): Promise<void> {
  return new Promise((done) => {
    const check = () => {
      const now = performance.now();
      if (now - lastScroll < 250 || now < movingUntil) return void setTimeout(check, 150);
      const idle = (window as unknown as { requestIdleCallback?: (f: () => void, o: object) => void }).requestIdleCallback;
      if (idle) idle(() => done(), { timeout: 500 });
      else setTimeout(done, 0);
    };
    check();
  });
}

/** The current picture of `el`, taking it if it's missing or `el` has changed size. */
/** `skip`: something inside `el` that the picture leaves out (the tab bar, when `el` is the whole app). */
/**
 * How to picture: the page (html2canvas); the scene as shown now; or the scene's moving layer
 * at rest, transforms ignored, under the scrim's even dark (for glass that only sits outside
 * the frame and slides its picture with the scene, see backdrop.ts sceneShift).
 */
export type PictureMode = 'page' | 'scene' | 'rest';
export function pictureOf(el: HTMLElement, skip?: Element | null, mode: PictureMode | boolean = 'page'): Promise<PagePicture | null> {
  const scene: PictureMode = mode === true ? 'scene' : mode === false ? 'page' : mode;
  const key = keyOf(el);
  const had = cache.get(el);
  if (had && had.key === key) return had.job;
  const job = take(el, key, skip ?? null, scene);
  const entry: { key: string; job: Promise<PagePicture | null>; done?: PagePicture | null } = { key, job };
  cache.set(el, entry);
  void job.then((p) => (entry.done = p));
  // The picture this one replaces is let go once the new one is in: iPhone Safari counts a
  // canvas against its memory cap until it's sized to zero, not when it's dropped.
  if (had) {
    void job.then((next) => {
      if (next) void had.job.then((old) => old && old !== next && release(old.slices.map((x) => x.canvas)));
    });
  }
  return job;
}

/** Drop the picture of `el`, so the next pictureOf takes a new one (the content changed in place). */
export function forget(el: HTMLElement) {
  // Marked out of date rather than dropped, so the next picture lets this one's canvases go.
  const had = cache.get(el);
  if (had) had.key = '';
}

/**
 * The picture of `el` right now, if one's taken and still up to date: no waiting, so a glass can
 * show a screen in the very frame it appears (pictureOf answers a frame or more later).
 */
export function pictureNow(el: HTMLElement): PagePicture | null {
  const had = cache.get(el);
  return had && had.key === keyOf(el) ? (had.done ?? null) : null;
}

/**
 * The last picture taken of `el`, even if it's out of date: for glass that has just appeared, to
 * bend something at once while the up-to-date picture is taken (a toast over a page that has
 * just changed showed plain grey for the length of a picture, Edward's iPhone, 8 Dec).
 */
export function pictureLast(el: HTMLElement): PagePicture | null {
  return cache.get(el)?.done ?? null;
}

/**
 * Calls `cb` when `el`'s content has changed in place and then stayed still for a moment, having
 * marked its picture out of date first. The picture is keyed by size, so a change that kept the
 * size (an amount rolling to a new one, a row changing group, rows and glows animating in) left
 * the glass bending what used to be there (Edward's iPhone, 6 Dec: grey smudges across the Scan
 * settlement pill). One watcher per element, shared by all the glass over it. Changes inside
 * glass and its labels (data-noglass) don't count: they aren't in the picture.
 */
export function onChangedInPlace(el: HTMLElement, cb: () => void): () => void {
  if (typeof MutationObserver === 'undefined') return () => {};
  let w = watchers.get(el);
  if (!w) {
    const entry: Watcher = { cbs: new Set(), timer: 0, lastAt: 0, mo: null as unknown as MutationObserver };
    const fire = () => {
      entry.timer = 0;
      // At most one new picture every few seconds: each one costs the phone a moment of work.
      const wait = entry.lastAt + MIN_GAP - performance.now();
      if (wait > 0) return void (entry.timer = window.setTimeout(fire, wait));
      entry.lastAt = performance.now();
      forget(el);
      entry.cbs.forEach((f) => f());
    };
    entry.mo = new MutationObserver((list) => {
      const real = list.some((m) => {
        const t = (m.target.nodeType === 1 ? m.target : m.target.parentElement) as Element | null;
        return !t?.closest?.('[data-noglass="1"]');
      });
      if (!real) return;
      // Wait for it to be still: a picture mid-animation is the same mistake.
      if (entry.timer) clearTimeout(entry.timer);
      entry.timer = window.setTimeout(fire, QUIET);
    });
    entry.mo.observe(el, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['style', 'class'] });
    watchers.set(el, entry);
    w = entry;
  }
  const mine = w;
  mine.cbs.add(cb);
  return () => {
    mine.cbs.delete(cb);
    if (!mine.cbs.size) {
      mine.mo.disconnect();
      if (mine.timer) clearTimeout(mine.timer);
      watchers.delete(el);
    }
  };
}
type Watcher = { cbs: Set<() => void>; timer: number; lastAt: number; mo: MutationObserver };
const watchers = new Map<HTMLElement, Watcher>();
/** How long the content must stay still after a change before it's pictured again. */
const QUIET = 600;
/** The least time between two pictures taken for in-place changes. */
const MIN_GAP = 3000;

/** Whether the picture of `el` is out of date (it changed size since). */
export function isStale(el: HTMLElement): boolean {
  const had = cache.get(el);
  return !had || had.key !== keyOf(el);
}

/** Inset shadows drawn the way browsers draw them: the shadow of a frame round the clipped box. */
function insetInto(g: CanvasRenderingContext2D, w: number, h: number, r: number, shadow: string, scale: number) {
  const far = w + h + 200;
  for (const m of shadow.matchAll(/inset\s+0(?:px)?\s+0(?:px)?\s+([\d.]+)px\s+(rgba?\([^)]*\))/g)) {
    g.save();
    g.beginPath();
    g.roundRect(0, 0, w, h, r);
    g.clip();
    g.shadowColor = m[2];
    g.shadowBlur = parseFloat(m[1]) * scale;
    g.shadowOffsetX = far * scale;
    // A frame round the box, drawn far off to the left: only its shadow lands in the box.
    g.beginPath();
    g.rect(-far - 200, -200, w + 400, h + 400);
    g.roundRect(-far, 0, w, h, r);
    g.fillStyle = '#000';
    g.fill('evenodd');
    g.restore();
  }
}

/**
 * A card's light (EdgeLight's GlowSpec), painted in this page as the browser paints it: the fill
 * rising from the bottom, the edge light and its white-hot part each faded by their mask, then
 * the rim. Painted here, not in html2canvas's copy of the page: there a laptop's Chrome drew the
 * inset shadows empty and the rest as a lime block (Edward, 7 Dec).
 */
function paintLight(spec: GlowSpec, w: number, h: number, r: number, scale: number): HTMLCanvasElement | null {
  const make = () => {
    const c = document.createElement('canvas');
    c.width = Math.round(w * scale);
    c.height = Math.round(h * scale);
    const g = c.getContext('2d');
    if (!g) return null;
    g.scale(scale, scale);
    return { c, g };
  };
  const out = make();
  if (!out) return null;
  const { g } = out;
  g.save();
  g.beginPath();
  g.roundRect(0, 0, w, h, r);
  g.clip();
  const fill = g.createLinearGradient(0, 0, 0, h);
  spec.fill.forEach((col, i) => fill.addColorStop(Math.min(1, Math.max(0, spec.stops[i] ?? 1)), col));
  g.fillStyle = fill;
  g.fillRect(0, 0, w, h);
  g.restore();
  const layer = (shadow: string, from: number | null, to: number) => {
    const L = make();
    if (!L) return;
    insetInto(L.g, w, h, r, shadow, scale);
    if (from != null) {
      L.g.globalCompositeOperation = 'destination-in';
      const fade = L.g.createLinearGradient(0, 0, 0, h);
      fade.addColorStop(Math.min(1, from / 100), 'rgba(0,0,0,0)');
      fade.addColorStop(Math.min(1, Math.max(from, to) / 100), 'rgba(0,0,0,1)');
      L.g.fillStyle = fade;
      L.g.fillRect(0, 0, w, h);
    }
    g.drawImage(L.c, 0, 0, w, h);
    L.c.width = 0;
    L.c.height = 0;
  };
  layer(spec.edge, spec.a, spec.b);
  if (spec.hot) layer(spec.hot, spec.hotFrom, 100);
  if (spec.rim) layer(spec.rim, null, 100);
  return out.c;
}

/** ?glass=debug: pictures record what they found (diag), read back in tests. */
const PIC_DEBUG = typeof window !== 'undefined' && !!window.location?.search.includes('glass=debug');

/** Each picture's own number, for its marks (take). */
let takeSeq = 0;

async function take(el: HTMLElement, key: string, skip: Element | null, scene: PictureMode): Promise<PagePicture | null> {
  const diag: Record<string, unknown> = { t0: Math.round(performance.now()) };
  await settled();
  // Changed again while waiting: the newer request takes over.
  if (keyOf(el) !== key || !el.isConnected) return null;
  const w = el.clientWidth, h = el.scrollHeight;
  if (!w || !h) return null;
  // As sharp as the screen, but the whole content must fit in one Safari canvas.
  const scale = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(MAX_AREA / (w * h)));
  const { default: html2canvas } = (await import('html2canvas')) as unknown as { default: Html2Canvas };
  // iPhone Safari can mark the picture "insecure" (tainted) from something drawn into it, and
  // then the glass may not read it at all ("The operation is insecure", Claims, 24 Nov). So the
  // picture is checked, and taken again leaving out the icons, then all images, until it's clean.
  const skipBase = (e: Element) => (!!skip && skip.contains(e)) || (e as HTMLElement).dataset?.noglass === '1';
  const leaveOut: ((e: Element) => boolean)[] = [
    () => false,
    (e) => e.tagName.toLowerCase() === 'svg',
    (e) => ['svg', 'img', 'canvas', 'video', 'picture'].includes(e.tagName.toLowerCase()),
  ];
  let shot: HTMLCanvasElement | null = null;
  if (scene !== 'page') shot = await paintScene(el, scale, scene === 'rest');
  else {
    // The picture is in layout points, as the glass reads it (it scales the picture with the
    // page itself). html2canvas measures what's on screen, so when the laptop's phone frame is
    // shrunk to fit the window (a CSS scale, 0.82 in a 1024 window), the picture came out 324
    // wide for a 393 page while the glass read it as 393: everything it bent drifted, and the
    // Edit and Scan settlement pills bent the lime glow from well below them (Edward, 7 Dec).
    // In the copy it pictures, the frame's scale is taken off.
    // Marked for its own copy only: two pictures are often taken at once (the page for the tab bar,
    // the content inside it for a pill), and one shared mark let one picture's copy find the other's
    // root, or none, so the glow layers weren't swapped and Chrome drew them as a lime block
    // (Edward's Chrome, 7 Dec: Scan settlement solid lime on first load).
    const tid = ++takeSeq;
    const rootMark = `data-picroot-${tid}`, lightMark = `data-light-${tid}`;
    el.setAttribute(rootMark, '');
    // Each card's light, painted here and laid onto the finished picture (below), not put in the
    // copy: as an image in the copy, iPhone Safari's last try (all images left out, for a picture
    // it marked insecure) dropped it, and the glass bent a dark card (Edward's iPhone, 8 Dec).
    const er = el.getBoundingClientRect();
    const ez = el.offsetWidth ? er.width / el.offsetWidth : 1;
    const lights = Array.from(el.querySelectorAll<HTMLElement>('[data-glowspec]')).map((e, k) => {
      e.setAttribute(lightMark, String(k));
      try {
        const spec = JSON.parse(e.dataset.glowspec ?? '') as GlowSpec;
        const w = e.offsetWidth, h = e.offsetHeight;
        // The card's own corner: the light is clipped to it, as the card clips it on screen.
        const card = e.parentElement;
        const r = Math.min(parseFloat(card ? getComputedStyle(card).borderTopLeftRadius : '') || 0, w / 2, h / 2);
        const b = e.getBoundingClientRect();
        const c = w && h ? paintLight(spec, w, h, r, scale) : null;
        return { c, x: (b.left - er.left) / ez, y: (b.top - er.top) / ez };
      } catch {
        return { c: null, x: 0, y: 0 };
      }
    });
    for (let i = 0; i < leaveOut.length; i++) {
      const out = leaveOut[i];
      shot = await html2canvas(el, {
        scale,
        backgroundColor: color.canvas,
        logging: false,
        // Skipped too: anything marked as not part of the scene (the camera's grain).
        ignoreElements: (e: Element) => skipBase(e) || out(e),
        // A layer html2canvas can't draw as the screen does (an inset glow under a CSS mask,
        // EdgeLight) is painted here as the browser paints it, and put in its place.
        onclone: (doc: Document) => {
          const view = doc.defaultView;
          for (let x = doc.querySelector<HTMLElement>(`[${rootMark}]`); x && view; x = x.parentElement) {
            const cs = view.getComputedStyle(x);
            if (cs.transform !== 'none') x.style.transform = 'none';
            if (cs.scale && cs.scale !== 'none') x.style.scale = 'none';
          }
          // Every light in the copy loses its CSS layers: drawn by html2canvas they come out as a
          // block. The painted lights go on the finished picture instead.
          // Inset shadows (a card's 1px rim, a pill's rims) came out as a fill over the whole box in
          // Edward's Chrome: the dark Claims card pictured as a 79 grey, not its 28, and the clear
          // glass over it read as a pale grey pill (7 Dec). They're hairlines; the picture leaves them out.
          const croot = doc.querySelector<HTMLElement>(`[${rootMark}]`);
          if (croot && view) {
            let n = 0;
            for (const x of [croot, ...Array.from(croot.querySelectorAll<HTMLElement>('*'))]) {
              const bs = view.getComputedStyle(x).boxShadow;
              if (bs && bs !== 'none' && bs.includes('inset')) {
                x.style.boxShadow = 'none';
                n++;
              }
            }
            diag.insets = n;
          }
          diag.root = !!doc.querySelector(`[${rootMark}]`);
          diag.lights = lights.map((l) => !!l.c);
          diag.copies = [];
          Array.from(doc.querySelectorAll<HTMLElement>('[data-glowspec]')).forEach((e) => {
            const k = e.getAttribute(lightMark);
            (diag.copies as unknown[]).push(k);
            const card = e.parentElement;
            if (!card) return;
            for (const part of Array.from(card.children) as HTMLElement[]) if (part === e || part.dataset.glowpart) part.style.display = 'none';
          });
          // Safari also marks the picture insecure from an SVG drawn as a background: the
          // squircle outline on a focused field (Squircles.web, sign-in, 7 Dec). Past the first
          // try those outlines are left out of the picture; the screen still shows them.
          if (i > 0) {
            for (const e of Array.from(doc.querySelectorAll<HTMLElement>('[style*="data:image/svg"]'))) e.style.backgroundImage = 'none';
          }
        },
      }).catch(() => null);
      // ?glass=debug&picfail=N: the first N tries count as insecure, as iPhone Safari's can, to test
      // the later tries on a computer.
      const forcedFail = PIC_DEBUG && i < Number(new URLSearchParams(window.location.search).get('picfail') ?? 0);
      if (!shot || (!forcedFail && readable(shot))) {
        leftOut = ['nothing', 'icons', 'images'][i];
        break;
      }
      release([shot]);
      shot = null;
      lastFailure = 'every picture came back insecure';
    }
    el.removeAttribute(rootMark);
    for (const e of Array.from(el.querySelectorAll(`[${lightMark}]`))) e.removeAttribute(lightMark);
    // The lights onto the picture, each over its card. 'lighten' keeps the lighter of light and
    // picture, so the dark card takes the light as it does on screen and the white words on it stay
    // white (the light sits under them there). Same-page canvases: the picture stays readable.
    const g = shot?.getContext('2d');
    if (g) {
      g.save();
      // html2canvas leaves its own transform on the context (its scale and the page's place on
      // screen): without this the lights landed off the picture, 574px to the left on a laptop.
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'lighten';
      for (const l of lights) if (l.c) g.drawImage(l.c, Math.round(l.x * scale), Math.round(l.y * scale));
      if (PIC_DEBUG) diag.drawn = lights.map((l) => {
        const lx = l.c ? Array.from(l.c.getContext('2d')!.getImageData(Math.floor(l.c.width / 2), Math.floor(l.c.height * 0.8), 1, 1).data) : null;
        const sx = Array.from(g.getImageData(Math.round((l.x + 176) * scale), Math.round((l.y + (l.c ? l.c.height / scale : 0) * 0.8) * scale), 1, 1).data);
        return { at: [Math.round(l.x), Math.round(l.y)], size: [l.c?.width ?? 0, l.c?.height ?? 0], shot: [shot?.width, shot?.height], scale, light80: lx, shot80: sx, op: g.globalCompositeOperation };
      });
      g.restore();
    }
    release(lights.flatMap((l) => (l.c ? [l.c] : [])));
    if (!shot && lastFailure === 'every picture came back insecure') return null;
  }
  if (!shot) {
    lastFailure = 'the page picture came back empty (out of canvas memory?)';
    return null;
  }
  // Slices no taller than the graphics chip takes in one texture.
  const tall = Math.max(OVERLAP * 2, Math.floor(Math.min(maxTexture(), 8192) / scale));
  const step = tall - OVERLAP;
  const slices: Slice[] = [];
  for (let top = 0; top < h; top += step) {
    const height = Math.min(tall, h - top);
    const c = document.createElement('canvas');
    c.width = shot.width;
    c.height = Math.round(height * scale);
    // Safari refuses a canvas once the page's canvases pass its memory cap: say so, don't throw.
    const g = c.getContext('2d');
    if (!g) {
      lastFailure = `no canvas for a slice (${c.width}x${c.height}): out of canvas memory`;
      release(slices.map((x) => x.canvas).concat(shot, c));
      return null;
    }
    g.drawImage(shot, 0, Math.round(top * scale), shot.width, c.height, 0, 0, c.width, c.height);
    slices.push({ top, height, canvas: c });
    if (top + height >= h) break;
  }
  // The whole-page shot is only the source of the slices. Safari keeps a canvas's memory until it's
  // collected unless it's sized to zero, and iPhone Safari caps all of a page's canvases together.
  release([shot]);
  lastFailure = '';
  // Debug only (?glass=debug): keep the pictures where a test can read them back.
  if (typeof window !== 'undefined' && window.location?.search.includes('glass=debug')) {
    const w2 = window as unknown as { __pics?: { el: HTMLElement; slices: Slice[]; scale: number }[] };
    diag.t1 = Math.round(performance.now());
    (w2.__pics ??= []).push({ el, slices, scale, diag } as never);
  }
  return { el, scale, width: w, slices };
}

/** The slice holding y to y + h (points down the content), or the nearest one at the ends. */
export function sliceAt(p: PagePicture, y: number, h: number): Slice {
  for (const s of p.slices) if (y >= s.top && y + h <= s.top + s.height) return s;
  return y < 0 ? p.slices[0] : p.slices[p.slices.length - 1];
}

/**
 * A picture of a scene (the scanner's photo, its paper and its scrim) drawn straight from what
 * is on screen: each photo, canvas and SVG at the box the browser shows it in. html2canvas gets
 * this kind of layered, transformed scene wrong (the photo at the wrong scale and place, the
 * paper's canvas missing), and the glass then bends that. Rotations aren't followed: the scene
 * is pictured at rest, where there are none (the paper draws its own turn).
 */
async function paintScene(el: HTMLElement, scale: number, rest = false): Promise<HTMLCanvasElement | null> {
  const w = el.clientWidth, h = el.scrollHeight;
  const c = document.createElement('canvas');
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  const g = c.getContext('2d');
  if (!g) return null;
  g.scale(scale, scale);
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  const o = el.getBoundingClientRect();
  const opacityOf = (e: Element) => {
    let a = 1;
    for (let n: Element | null = e; n && n !== el.parentElement; n = n.parentElement) a *= parseFloat(getComputedStyle(n).opacity || '1');
    return a;
  };
  const load = (src: string) =>
    new Promise<HTMLImageElement | null>((done) => {
      const im = new Image();
      im.onload = () => (im.decode ? im.decode().then(() => done(im), () => done(im)) : done(im));
      im.onerror = () => done(null);
      im.src = src;
    });
  // At rest: each element's layout box, which CSS transforms don't move.
  const restBox = (e: HTMLElement) => {
    let x = 0, y = 0;
    for (let n: HTMLElement | null = e; n && n !== el; n = n.offsetParent as HTMLElement | null) {
      x += n.offsetLeft;
      y += n.offsetTop;
      if (n.offsetParent === el) break;
    }
    return { left: x, top: y, width: e.offsetWidth, height: e.offsetHeight };
  };
  for (const e of Array.from(el.querySelectorAll('*'))) {
    if (e.closest('[data-noglass="1"]')) continue;
    if (e instanceof SVGElement && (e.ownerSVGElement || rest)) continue; // drawn with its <svg>; at rest, the scrim is even
    let x: number, y: number, r: { width: number; height: number };
    if (rest && e instanceof HTMLElement) {
      const b = restBox(e);
      x = b.left;
      y = b.top;
      r = b;
    } else {
      const b = e.getBoundingClientRect();
      x = b.left - o.left;
      y = b.top - o.top;
      r = b;
    }
    if (!r.width || !r.height) continue;
    const a = opacityOf(e);
    if (a <= 0.01) continue;
    g.globalAlpha = a;
    if (e instanceof HTMLCanvasElement) {
      g.drawImage(e, x, y, r.width, r.height);
    } else if (e instanceof HTMLVideoElement) {
      // The live camera (the scanner on the web): its current frame, cropped to cover as the
      // video is. Left out, the glass over it pictured plain black (Edward, 5 Dec).
      const vw = e.videoWidth, vh = e.videoHeight;
      if (!vw || !vh) continue;
      const k = Math.max(r.width / vw, r.height / vh);
      const iw = vw * k, ih = vh * k;
      g.save();
      g.beginPath();
      g.rect(x, y, r.width, r.height);
      g.clip();
      try {
        g.drawImage(e, x + (r.width - iw) / 2, y + (r.height - ih) / 2, iw, ih);
      } catch {
        // A frame not ready yet: the next picture has it.
      }
      g.restore();
    } else if (e instanceof SVGSVGElement) {
      // Sized on a copy (its own width and height may be "100%", which means nothing alone).
      const copy = e.cloneNode(true) as SVGSVGElement;
      copy.setAttribute('width', String(r.width));
      copy.setAttribute('height', String(r.height));
      copy.removeAttribute('class');
      copy.removeAttribute('style');
      const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' }));
      const im = await load(url);
      URL.revokeObjectURL(url);
      if (im) g.drawImage(im, x, y, r.width, r.height);
    } else if (e instanceof HTMLElement && !(e instanceof HTMLImageElement)) {
      const cs = getComputedStyle(e);
      const m = /url\(["']?([^"')]+)["']?\)/.exec(cs.backgroundImage);
      if (!m) continue;
      const im = await load(m[1]);
      if (!im) continue;
      // Cover (the photo) or contain, centred, as the browser sizes it.
      const fit = cs.backgroundSize === 'contain' ? Math.min : Math.max;
      const k = fit(r.width / im.naturalWidth, r.height / im.naturalHeight);
      const iw = im.naturalWidth * k, ih = im.naturalHeight * k;
      g.save();
      g.beginPath();
      g.rect(x, y, r.width, r.height);
      g.clip();
      g.drawImage(im, x + (r.width - iw) / 2, y + (r.height - ih) / 2, iw, ih);
      g.restore();
    }
  }
  g.globalAlpha = 1;
  if (rest) {
    g.fillStyle = protoColor.scrim;
    g.fillRect(0, 0, w, h);
  }
  return c;
}
