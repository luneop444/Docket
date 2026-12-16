import { router, usePathname } from 'expo-router';
import { tapActiveTab } from './tabTop';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createGlass, type Glass } from './glassGL';
import { needsYou, settlementDue } from '../logic/claims';
import { useNow } from '../state/useNow';
import { useClaims } from '../state/useClaims';
import { color, fontFamily, glassLift, isDark, type } from '../theme/tokens';
import { TAB_PILL, useTabSpace } from './Chrome';
import { BAR_TINT_GL, GLASS_CHROMA, frostSlice, GLASS_RIM, isFrosted, GLASS_STANDIN, glassK, glassReach, lensMap, mapData, scrollerUnder } from './glassLook';
import { CHANGE_EVENT, MOVE_EVENT } from './contentMove';
import { forget, isStale, pictureFailure, pictureLeftOut, pictureNow, pictureOf, pictureWait, sliceAt, type PagePicture, type Slice } from './pagePicture';
import { BEND, SPEC } from './glassPicture';
import { TabCompaniesIcon, TabPaycheckIcon, TabTodayIcon } from './Icons';
import { tabsPicture } from './tabsPicture';
import { LIVE_GLASS, LiveGlassFilter } from './LiveGlassFilter.web';
import { BAR_STRETCH, BLOOM, Lens, LENS_TALL } from './tabLens';

export { mapData, scrollerUnder };

/** Debug only: draws the exact part of the picture the glass just took in, so a screenshot shows what it holds. */
/**
 * The glow round the lens (tabLens.ts BLOOM): white at BLOOM.a across the lens, falling off as
 * e^(-d/reach) with the distance d from its edge. Drawn across three bar widths, centred.
 */
function bloomFill(width: number, tabW: number) {
  if (!width) return 'none';
  const W = width * 3, mid = W / 2, half = tabW / 2;
  const stops: string[] = [];
  for (const d of [600, 300, 200, 150, 110, 80, 55, 35, 18, 8, 0]) {
    const a = (BLOOM.a * Math.exp(-d / BLOOM.reach)).toFixed(4);
    stops.push(`rgba(255,255,255,${a}) ${(((mid - half - d) / W) * 100).toFixed(3)}%`);
  }
  const right = stops.map((st) => st).reverse().map((st) => {
    const [c, pct] = st.split(') ');
    return `${c}) ${(100 - parseFloat(pct)).toFixed(3)}%`;
  });
  return `linear-gradient(to right, ${stops.join(', ')}, ${right.join(', ')})`;
}

/** The plain page colour, for the glass to read until a screen's picture is in. */
let blank: HTMLCanvasElement | null = null;
function blankPage() {
  if (blank) return blank;
  blank = document.createElement('canvas');
  blank.width = blank.height = 2;
  const ctx = blank.getContext('2d');
  if (ctx) {
    ctx.fillStyle = color.canvas;
    ctx.fillRect(0, 0, 2, 2);
  }
  return blank;
}

type Box = { left: number; top: number; width: number; height: number };
function showTexture(f: HTMLCanvasElement, sl: { top: number }, cr: Box, br: Box, scale: number) {
  const out = document.getElementById('glass-debug-texture') as HTMLCanvasElement | null;
  if (!out) return;
  out.width = Math.round(br.width * 2);
  out.height = 96;
  const g = out.getContext('2d');
  if (!g) return;
  const y = (br.top - cr.top - sl.top) * scale, x = (br.left - cr.left) * scale;
  g.drawImage(f, x, y, br.width * scale, br.height * scale, 0, 0, out.width, out.height);
}

const TABS = [
  { href: '/today', label: 'Today', Icon: TabTodayIcon },
  { href: '/paycheck', label: 'Claims', Icon: TabPaycheckIcon },
  { href: '/companies', label: 'Companies', Icon: TabCompaniesIcon },
] as const;

const PAD = 4;
const PILL_H = TAB_PILL - PAD * 2;
/** Room round the bar for the lifted lens, which stands out above and below it. */
const ROOM = Math.ceil((PILL_H * LENS_TALL - TAB_PILL) / 2) + 4;
/** How much rounder than a capsule the lifted lens is (its corners grow less than its height). */
const CORNER_LAG = 0.28;
/** The lens's canvas: as big as the lens gets, moved with it, so it draws no more than it must. */
const LENS_CV_H = Math.ceil(PILL_H * LENS_TALL) + 2;
/**
 * The lifted lens's rim, drawn by its glass. Dark: measured from the recording, a 1pt line at
 * 30% white (106-126 over the bar's 42). Light: the all-round line of the app's glass rim (45%).
 */
const LENS_RIM = isDark ? 0.3 : 0.45;

/**
 * Tint, pill and icons from Edward's reference (Reddit's iOS 26 tab bar, 17 Nov): white
 * glass at 62%, a light grey pill, black icons (filled when selected, outlined otherwise)
 * and black labels. Size, frost and bend stay as they were.
 */
/** The selected pill: light grey glass over the bar. */
const PILL_TINT = color.pill;


const rgba = (r: number, g: number, b: number, a: number): [number, number, number, number] => [r / 255, g / 255, b / 255, a];
/** The tints as the shader takes them: colour and strength. */
const PILL_TINT_GL = isDark ? rgba(255, 255, 255, 0.12) : rgba(215, 216, 218, 0.5);


interface Current {
  path: string;
  p: PagePicture;
  /** The slice the glass has loaded. */
  slice: Slice | null;

}

/**
 * Web tab bar in liquid glass: a clear glass bar holding a grey glass pill that slides
 * between tabs. Both bend the page under them at their rims, with a colour split and a
 * shaded edge, live on every frame (see glassGL.ts). The page is the screen's one picture of
 * its content (pagePicture.ts), shared with any other glass on it and taken once the screen
 * settles; scrolling only moves the glass over it, so nothing is pictured mid-scroll.
 */
export function TabBar() {
  const path = usePathname();
  // Claims that need the driver to do something: a count on the Claims tab, like an iOS badge.
  // What needs you on Claims: claims to send or ask about, and on settlement day, the
  // settlement to check (its reminder, now that Today doesn't carry a card for it).
  const claims = useClaims();
  const now = useNow();
  const todo = claims.filter(needsYou).length + (settlementDue(claims, now) ? 1 : 0);
  const { pillBottom } = useTabSpace();
  const barRef = useRef<HTMLDivElement>(null);
  const barBgRef = useRef<HTMLDivElement>(null);
  const lensBoxRef = useRef<HTMLDivElement>(null);
  const standRef = useRef<HTMLDivElement>(null);
  const standFillRef = useRef<HTMLDivElement>(null);
  const selRef = useRef<HTMLDivElement>(null);
  const barCv = useRef<HTMLCanvasElement>(null);
  const pillCv = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const routeIndex = Math.max(0, TABS.findIndex((t) => t.href === path));
  // The lens leaves on the tap; the next screen shows as it arrives.
  const [tapped, setTapped] = useState<number | null>(null);
  const index = tapped ?? routeIndex;
  // A switch under way (see tabLens.ts): from where, to which tab, since when.
  // t0 stays unset for the two frames the new screen takes to render, so none of the lens's
  // frames are lost to it.
  const anim = useRef({ on: false, to: routeIndex, started: false, waited: 0, href: '', since: 0, last: 0, hold: 0 });
  const lens = useRef(new Lens());
  const placed = useRef(false);
  const downAt = useRef(0);
  const bloomRef = useRef<HTMLDivElement>(null);
  // Heavy work (taking, frosting, uploading a picture) waits till the switch is settled to the
  // eye: it holds the main thread, where the lens, fill and glow are drawn.
  const holdHeavy = () => anim.current.on && (!anim.current.started || !lens.current.quiet());
  const pathRef = useRef(path);
  const [moving, setMoving] = useState(false);
  const geo = useRef({ tabW: 0, width: 0 });
  const liveRef = useRef(false);
  // The glass is live for the screen its picture was taken of.
  const [liveFor, setLiveFor] = useState<string | null>(null);
  // Only ever for the screen that's showing. Holding the last screen's picture across a switch
  // showed that screen through the glass (leaving Today: its lime card, round the bar).
  // The glass runs whenever WebGL does. Until a screen's picture is in, it reads the plain page
  // colour (see blank), so the lens and the tabs in it always draw; the page's detail follows.
  const [glassOn, setGlassOn] = useState(false);
  const live = glassOn;
  // The bar's own glass waits for this screen's picture. Till then the stand-in shows: the same
  // tint, frost, edge and lift, its blur reading the real screen from the first frame. Drawing
  // the WebGL glass over a plain colour first showed a flat bar for most of a second, then the
  // glass popped in (Edward, 15 Dec: "loading in too slow, I want it there instantly").
  const barLive = !LIVE_GLASS && glassOn && liveFor === path;
  // Where the browser can bend the live page (Chromium), the bar and the resting pill are that
  // glass: no picture to wait for, so they show a new screen the moment it's there. The shader
  // still draws the pill while it moves (the lift, the magnifying), from the picture when one's in.
  const fid = `lg${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [liveMaps, setLiveMaps] = useState<{ bar: string; pill: string; w: number; tw: number } | null>(null);
  const blankIn = useRef(false);
  // The selected look is drawn by the pill's glass once its picture is in (tabsPicture.ts).
  const [tabsIn, setTabsIn] = useState(false);
  // Prototype diagnosis: open any page with ?glass=debug to see what the glass did last.
  const [debug] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      if (new URLSearchParams(window.location.search).get('glass') === 'debug') sessionStorage.setItem('glass', 'debug');
      return sessionStorage.getItem('glass') === 'debug';
    } catch {
      return false;
    }
  });
  const [note, setNote] = useState('starting');

  useEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const tabW = width ? (width - PAD * 2) / TABS.length : 0;
  useEffect(() => {
    if (!LIVE_GLASS || !width || !tabW) return;
    let alive = true;
    void Promise.all([lensMap(width, TAB_PILL), lensMap(tabW, PILL_H)]).then(([bar, pill]) => alive && setLiveMaps({ bar, pill, w: width, tw: tabW }));
    return () => {
      alive = false;
    };
  }, [width, tabW]);
  const liveGlass = LIVE_GLASS && !!liveMaps && liveMaps.w === width;
  // The shader's pill shows only while it moves, where the live glass is on.
  const pillLive = live && (!liveGlass || moving);
  useLayoutEffect(() => {
    pathRef.current = path;
    geo.current = { tabW, width };
    liveRef.current = live;
  });
  const scale = typeof window === 'undefined' ? 1 : Math.min(2, window.devicePixelRatio || 1);

  const gls = useRef<{ bar: Glass; pill: Glass } | null>(null);
  const pic = useRef<Current | null>(null);

  // One frame: where the page, the bar and the pill are now.
  const frame = useCallback(() => {
    const nav = barRef.current, box = lensBoxRef.current, bg = barBgRef.current;
    if (!nav || !box || !bg) return;
    const { tabW: tw, width: nw } = geo.current;
    if (!tw) return;
    // Where the lens is now (tabLens.ts).
    const a = anim.current;
    if (!placed.current) {
      lens.current.place(PAD + a.to * tw + tw / 2, tw);
      placed.current = true;
    }
    const st = lens.current.state();
    const cx = st.cx;
    const lw = tw * st.wide, lh = PILL_H * (1 + (LENS_TALL - 1) * st.lift);
    const lr = lh / 2 - CORNER_LAG * (lh - PILL_H);
    const sx = 1 + BAR_STRETCH.x * st.stretch, sy = 1 + BAR_STRETCH.y * st.stretch;
    // Read before writing, so the frame doesn't lay the page out twice. The bar stretches about
    // its centre, so its box is worked out rather than read.
    const nr = nav.getBoundingClientRect(), xr = box.getBoundingClientRect();
    // On-screen points per layout point: under 1 when a laptop's phone frame is scaled to fit
    // the window. The lens is laid out in layout points and drawn where the screen shows it, so
    // its box, corner and bend are scaled by it; unscaled, the lens was a fifth too big for its
    // tab and showed "Com" of the next one (Edward, 7 Dec).
    const zz = nav.offsetWidth ? nr.width / nav.offsetWidth : 1;
    const br = { left: nr.left - (nr.width * (sx - 1)) / 2, top: nr.top - (nr.height * (sy - 1)) / 2, width: nr.width * sx, height: nr.height * sy };
    const pr = { left: nr.left + (cx - lw / 2) * zz, top: nr.top + ((TAB_PILL - lh) / 2) * zz, width: lw * zz, height: lh * zz };
    bg.style.transform = st.stretch > 0.001 ? `scale(${sx}, ${sy})` : '';
    // The glow round the lens, slid and faded on the compositor.
    const bl = bloomRef.current;
    if (bl) {
      bl.style.transform = `translate3d(${cx - nw * 1.5}px, 0, 0)`;
      bl.style.opacity = String(st.bloom);
    }
    // On whole device pixels, so the tabs it draws stay as sharp as the row itself.
    const snap = (v: number) => Math.round(v * scale) / scale;
    const lx = snap(ROOM + cx - tw / 2), ly = snap(ROOM + (TAB_PILL - LENS_CV_H) / 2);
    const lc = pillCv.current;
    if (lc) lc.style.transform = `translate3d(${lx}px, ${ly}px, 0)`;
    // The selected look shows only inside the lens.
    const sel = selRef.current;
    if (sel) {
      const l = ROOM + cx - lw / 2, t = ROOM + (TAB_PILL - lh) / 2;
      sel.style.clipPath = `inset(${t}px ${nw + ROOM * 2 - l - lw}px ${t}px ${l}px round ${lr}px)`;
    }
    // The plain stand-in, for when the glass isn't live.
    // Hidden under live glass, so left alone then: resizing it is layout work on every frame.
    const sd = standRef.current, sf = standFillRef.current;
    if (sd && sf && (!liveRef.current || !a.on)) {
      sd.style.transform = `translate3d(${ROOM + cx - lw / 2}px, ${ROOM + (TAB_PILL - lh) / 2}px, 0)`;
      sd.style.width = `${lw}px`;
      sd.style.height = `${lh}px`;
      sd.style.borderRadius = `${lr}px`;
      sd.style.boxShadow = st.rim > 0.01 ? GLASS_RIM : 'none';
      sf.style.opacity = String(st.fill);
    }
    const g = gls.current, p = pic.current;
    if (!g) return;
    let pageOrigin: [number, number] = [0, 0], pageSize: [number, number] = [1, 1];
    if (!p) {
      // No picture of this screen yet: the plain page colour, never the last screen's.
      if (!blankIn.current) {
        const b = blankPage();
        g.bar.setPage(b);
        g.pill.setPage(b);
        blankIn.current = true;
      }
    } else {
      const cr = p.p.el.getBoundingClientRect();
      // The picture is in layout points; on a laptop the phone frame is scaled to fit the window
      // (0.82 in a 1024 window), so screen points are turned into the picture's, and the picture
      // is scaled back up to where the page is on screen (as LiquidGlass does). Without it the
      // bar bent the page from the wrong place, lower the smaller the frame (Edward, 7 Dec).
      const z = p.p.width ? cr.width / p.p.width : 1;
      // The slice holding the bar and everything its rim reads.
      const reach = glassReach(TAB_PILL);
      const sl = sliceAt(p.p, (br.top - cr.top) / z - reach, TAB_PILL + reach * 2);
      // Mid-switch a slice that still needs frosting waits (that holds the main thread, where the
      // lens is drawn); one frosted ahead of time (warm) goes straight in. The plain colour shows
      // till then.
      if (sl !== p.slice && holdHeavy() && !isFrosted(sl)) {
        if (!blankIn.current) {
          const b = blankPage();
          g.bar.setPage(b);
          g.pill.setPage(b);
          blankIn.current = true;
        }
      } else if (sl !== p.slice) {
        let f: HTMLCanvasElement;
        try {
          f = frostSlice(sl, p.p.scale);
        } catch (e) {
          pic.current = null;
          blankIn.current = false;
          setNote(`frost failed: ${e instanceof Error ? e.message : String(e)}`);
          return;
        }
        const err = g.bar.setPage(f) | g.pill.setPage(f);
        p.slice = sl;
        blankIn.current = false;
        if (debug) {
          showTexture(f, sl, cr, br, p.p.scale);
          setNote((n) => `${n.split(' · upload')[0]} · upload ${err ? `failed (${err})` : 'ok'} ${f.width}x${f.height}`);
        }
        // Didn't go in (out of memory on iPhone): the plain colour, from the next frame.
        if (err) pic.current = null;
      }
      if (p.slice === sl) {
        pageOrigin = [cr.left, cr.top + sl.top * z];
        pageSize = [p.p.width * z, sl.height * z];
      }
    }
    // Ready once both the page (just above) and the lens maps are in. Checking before handing
    // the page over (19 Nov) meant it never drew, and the bar showed its plain stand-in.
    if (!g.bar.ready() || !g.pill.ready()) return;
    const base = {
      pageOrigin,
      pageSize,
      barOrigin: [br.left, br.top] as [number, number],
      barSize: [br.width, br.height] as [number, number],
      pillOrigin: [pr.left, pr.top] as [number, number],
      pillSize: [pr.width, pr.height] as [number, number],
      scale,
      barK: glassK(TAB_PILL).map((k) => k * zz) as [number, number],
      lensK: glassK(lh).map((k) => k * zz) as [number, number],
      chroma: GLASS_CHROMA,
      spec: SPEC,
      // No rim on the resting pill: inside the bar its bright top and dark bottom read as an
      // outline. It's told apart by its grey against the bar's white, as in iOS 26's tab bar.
      // Lifted into a lens it has the glass's full rim, as in the recording.
      pillSpec: SPEC * st.rim,
      pillR: lr * zz,
      mag: st.mag,
      tabsBend: st.lift,
      tabsOrigin: [nr.left, nr.top] as [number, number],
      tabsSize: [nr.width, nr.height] as [number, number],
      rimA: LENS_RIM * st.rim,
      barTint: BAR_TINT_GL,
      pillTint: [PILL_TINT_GL[0], PILL_TINT_GL[1], PILL_TINT_GL[2], PILL_TINT_GL[3] * st.fill] as [number, number, number, number],
    };
    // Mid-switch the bar's glass isn't redrawn: it only stretches (2.3%), which its canvas does
    // with it, and each WebGL draw is a cost on the frame.
    // Every frame, the bar too. Skipping it mid-switch (it only stretches) left the last screen
    // in the bar after a switch (Edward's recording, 4 Dec: Companies' logos under Claims):
    // Safari doesn't reliably keep a single WebGL frame, and can show the one before.
    if (!LIVE_GLASS) g.bar.draw({ ...base, outOrigin: [br.left, br.top], outSize: [br.width, br.height], bufSize: [nr.width, nr.height], isPill: false });
    // The lens canvas sits lx, ly into its box in layout points; on screen that's scaled by zz.
    g.pill.draw({ ...base, outOrigin: [xr.left + lx * zz, xr.top + ly * zz], outSize: [tw * zz, LENS_CV_H * zz], bufSize: [tw, LENS_CV_H], isPill: true });
    // The content changed size (a section opened): its new picture comes once nothing scrolls.
    if (p && isStale(p.p.el)) takePicture.current();
  }, [scale, debug]);

  // The screen's picture, shared and taken once it settles.
  const retries = useRef(0);
  const picLater = useRef(false);
  const takePicture = useRef<() => void>(() => {});
  const picture = useCallback(() => {
    const bar = barRef.current;
    if (!bar) return;
    const scroller = scrollerUnder(bar);
    // Right after a tab switch the new screen may not be laid out yet: look again shortly.
    if (!scroller && retries.current < 4) {
      retries.current++;
      setTimeout(() => takePicture.current(), 400);
      return;
    }
    // A screen too short to scroll: the whole app root, less the bar itself.
    const content = ((scroller?.firstElementChild as HTMLElement | null) ?? document.getElementById('root')) as HTMLElement | null;
    if (!content) return setNote('nothing under the bar to draw');
    // A picture taken ahead of time (warm, below) is used at once, mid-switch too: the bar shows
    // the new screen the moment the page changes. Taking a new one holds the main thread (most
    // of a second on an iPhone), where the lens is drawn, so that waits till the switch has
    // settled; the plain colour shows till then.
    if (holdHeavy() && isStale(content)) {
      picLater.current = true;
      return;
    }
    const at = path;
    // Taken ahead of time: in now, this frame.
    const ready = pictureNow(content);
    if (ready) {
      pic.current = { path: at, p: ready, slice: null };
      setLiveFor(at);
      frame();
      return;
    }
    setNote('picturing the screen');
    void pictureOf(content, bar.parentElement).then((p) => {
      if (!p) return setNote(`no picture: ${pictureFailure() || 'superseded or empty'}`);
      if (at !== path) return;
      pic.current = { path: at, p, slice: null };
      setLiveFor(at);
      warmSoon.current();
      setNote(`live · of "${(content.textContent || '').trim().slice(0, 14)}" · ${scroller ? 'scrolling list' : 'whole screen'} · ${p.slices.length} slice(s) at ${p.scale.toFixed(2)}x · left out ${pictureLeftOut()}`);
      // Drawn now, not next frame, so the bar changes with the page.
      frame();
    });
  }, [path, frame]);
  useEffect(() => {
    takePicture.current = () => void picture();
  }, [picture]);

  // The other tabs, pictured ahead of time while nothing's happening, so switching to one finds
  // its picture ready and the glass is live at once instead of after a fresh picture (about a
  // second). The tabs are all mounted from the start (lazy off) and stay laid out when hidden.
  // One at a time, spaced out, since each picture holds the main thread for a moment.
  const warmSoon = useRef<() => void>(() => {});
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    let busy = false;
    const warm = async () => {
      const bar = barRef.current;
      if (!bar || busy) return;
      busy = true;
      const here = scrollerUnder(bar);
      const all = Array.from(document.querySelectorAll<HTMLElement>('div')).filter((e) => {
        if (e === here || !e.firstElementChild || e.clientWidth < 200) return false;
        const oy = getComputedStyle(e).overflowY;
        return oy === 'auto' || oy === 'scroll';
      });
      for (const e of all) {
        // Not while a switch is drawing (see picture()).
        while (holdHeavy()) await new Promise((r) => setTimeout(r, 150));
        const content = e.firstElementChild as HTMLElement;
        if (!isStale(content)) continue;
        const p = await pictureOf(content, bar.parentElement);
        // Its frosted copy too: making that on the switch was most of what was left of the wait.
        for (const sl of p?.slices ?? []) {
          while (holdHeavy()) await new Promise((r) => setTimeout(r, 150));
          frostSlice(sl, p!.scale);
        }
        await new Promise((r) => setTimeout(r, 300));
      }
      busy = false;
    };
    warmSoon.current = () => {
      clearTimeout(t);
      t = setTimeout(() => void warm(), 1500);
    };
    return () => clearTimeout(t);
  }, []);

  // Set up the glass once the canvases and sizes are known; maps are built once per size.
  useEffect(() => {
    const bc = barCv.current, pc = pillCv.current;
    if (!bc || !pc || !width || !tabW) return;
    if (!gls.current) {
      try {
        const bar = createGlass(bc), pill = createGlass(pc);
        if (!bar || !pill) {
          void Promise.resolve().then(() => setNote('this browser has no WebGL'));
          return;
        }
        gls.current = { bar, pill };
      } catch (e) {
        void Promise.resolve().then(() => setNote(`glass failed: ${e instanceof Error ? e.message : String(e)}`));
        return;
      }
    }
    const g = gls.current;
    let alive = true;
    Promise.all([
      mapData(lensMap(width, TAB_PILL), width, TAB_PILL, { x: 0, y: 0, w: width, h: TAB_PILL }, scale),
      mapData(lensMap(tabW, PILL_H), tabW, PILL_H, { x: 0, y: 0, w: tabW, h: PILL_H }, scale),
    ]).then(([bm, lm]) => {
      if (!alive) return;
      g.bar.setMaps(bm, lm);
      g.pill.setMaps(bm, lm);
      setGlassOn(true);
      requestAnimationFrame(frame);
    });
    const row = selRef.current?.firstElementChild as HTMLElement | null, nav = barRef.current;
    if (row && nav)
      void tabsPicture(row, nav.getBoundingClientRect(), scale).then((cv) => {
        if (!alive || !cv) return;
        g.pill.setTabs(cv);
        setTabsIn(true);
        requestAnimationFrame(frame);
      });
    return () => {
      alive = false;
    };
  }, [width, tabW, scale, frame]);

  // A new screen needs its picture the moment it's shown, so the bar changes with the page
  // (Edward, 4 Dec: it changed only once the switch had settled). Straight after the router
  // commits it, before it's painted: at once if it was pictured ahead of time. Two more looks
  // follow, for a screen still laying out or settling (a short one like Paycheck never scrolls
  // to prompt another); they cost nothing when the picture is unchanged.
  useLayoutEffect(() => {
    pic.current = null;
    retries.current = 0;
    picture();
    // Drawn now, before the new screen's first paint: its picture if it was taken ahead of time,
    // else the plain colour. Never the last screen's, for even a frame.
    frame();
    let raf = requestAnimationFrame(() => (raf = requestAnimationFrame(() => picture())));
    const t = setTimeout(() => picture(), 900);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
    };
  }, [path, picture, frame]);

  // The screen changing in place (the arrival answered: a short "Parked" note becomes the whole
  // stop) left the glass on the old picture, since a screen that fills the phone keeps its size,
  // and size is all that marks a picture stale; the bar read flat (Edward, 8 Dec). Watch what was
  // pictured for parts coming and going (not text ticking, like a running clock), and once it's
  // been still a moment, picture it again.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    let watched: Element | null = null;
    const mo = new MutationObserver((recs) => {
      // What's behind the bar changed (a list re-sorted, a section opened): the picture is of
      // the old screen from this moment. Drop to the stand-in at once, whose blur reads the real
      // screen, so the bar changes with the page; the glass returns when the new picture is in
      // (Edward, 15 Dec: "as soon as the page changes the nav bar should change too").
      const bar = barRef.current, p = pic.current;
      if (bar && p) {
        const br = bar.getBoundingClientRect();
        const behind = recs.some((r) => {
          const e = r.target instanceof Element ? r.target : r.target.parentElement;
          if (!e) return false;
          const q = e.getBoundingClientRect();
          return q.bottom > br.top - 40 && q.top < br.bottom + 40 && q.right > br.left && q.left < br.right;
        });
        if (behind) {
          forget(p.p.el);
          pic.current = null;
          setLiveFor(null);
          frame();
        }
      }
      clearTimeout(t);
      t = setTimeout(() => {
        document.dispatchEvent(new Event(CHANGE_EVENT));
        if (!pic.current) takePicture.current();
      }, 250);
    });
    const look = setInterval(() => {
      const el = pic.current?.p.el ?? null;
      if (el !== watched) {
        mo.disconnect();
        if (el) mo.observe(el, { childList: true, subtree: true });
        watched = el;
      }
    }, 300);
    return () => {
      clearInterval(look);
      clearTimeout(t);
      mo.disconnect();
    };
  }, [frame]);

  // Every frame something moves: scrolling, and the pill's slide.
  useEffect(() => {
    let raf = 0;
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(() => {
        raf = 0;
        frame();
      });
    };
    document.addEventListener('scroll', kick, { capture: true, passive: true });
    document.addEventListener(MOVE_EVENT, kick);
    // Re-sorted in place (same size): picture it again, keeping the old one up until then.
    const changed = () => {
      const p = pic.current;
      if (!p) return;
      forget(p.p.el);
      void picture();
    };
    document.addEventListener(CHANGE_EVENT, changed);
    const onResize = () => {
      pic.current = null;
      setLiveFor(null);
      setTimeout(() => picture(), 250);
    };
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('scroll', kick, { capture: true });
      document.removeEventListener(MOVE_EVENT, kick);
      document.removeEventListener(CHANGE_EVENT, changed);
      window.removeEventListener('resize', onResize);
    };
  }, [frame, picture]);

  // The switch, drawn every frame until it's done (tabLens.ts). The new screen shows as the
  // lens arrives, as in the recording.
  const run = useRef(0);
  const step = useCallback(() => {
    const a = anim.current;
    const now = performance.now();
    if (!a.started) {
      // The router commits the new screen a little after the tap (100ms+ for Companies): wait for
      // it, then two frames for it to render (at most half a second, should it never come).
      const there = pathRef.current.startsWith(a.href) || now - a.since > 500;
      if (there && ++a.waited >= 2) {
        a.started = true;
        a.last = now;
        const tw = geo.current.tabW;
        lens.current.go(PAD + a.to * tw + tw / 2, tw, a.hold);
      }
      // Drawn while it waits too: the bar has to show the new screen from its first frame, and
      // Safari can bring back an older frame of a canvas that isn't drawn again.
      frame();
      run.current = requestAnimationFrame(step);
      return;
    }
    lens.current.step((now - a.last) / 1000);
    a.last = now;
    frame();
    // Settled to the eye: the new screen's picture now, not after the last trace of glow.
    if (picLater.current && lens.current.quiet()) {
      picLater.current = false;
      takePicture.current();
    }
    if (!lens.current.busy()) {
      a.on = false;
      run.current = 0;
      frame();
      setMoving(false);
      setTapped(null);
      if (picLater.current) {
        picLater.current = false;
        takePicture.current();
      }
      return;
    }
    run.current = requestAnimationFrame(step);
  }, [frame]);
  useEffect(() => () => cancelAnimationFrame(run.current), []);

  // Settled on a tab some other way (a link, the back button): the pill goes straight there.
  useLayoutEffect(() => {
    if (anim.current.on) return;
    anim.current.to = index;
    if (tabW) {
      lens.current.place(PAD + index * tabW + tabW / 2, tabW);
      placed.current = true;
    }
    frame();
  }, [index, tabW, frame]);

  const go = (i: number, href: (typeof TABS)[number]['href']) => {
    // Already here: back to the top, as on iOS.
    if (i === index) return tapActiveTab(href);
    const a = anim.current, tw = geo.current.tabW;
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !tw) {
      // No lift and no slide for reduced motion (WCAG 2.3.3): it's just there.
      a.on = false;
      a.to = i;
      if (tw) lens.current.place(PAD + i * tw + tw / 2, tw);
      frame();
      router.navigate(href);
      return;
    }
    // The lens carries on from wherever it is (it's physics), so a second tap mid-switch just
    // sends it somewhere new. It stays lifted as long as the finger was down.
    const now = performance.now();
    const hold = downAt.current && now - downAt.current < 1000 ? (now - downAt.current) / 1000 : 0;
    downAt.current = 0;
    anim.current = { on: true, to: i, started: false, waited: 0, href, since: now, last: now, hold };
    // The screen first, while nothing's moving: rendering it holds the main thread, where the
    // lens is drawn. As the old pill did (it slid on the compositor after the switch).
    router.navigate(href);
    setTapped(i);
    setMoving(true);
    cancelAnimationFrame(run.current);
    run.current = requestAnimationFrame(step);
  };

  return (
    <div style={{ ...S.wrap, bottom: pillBottom }}>
      {debug ? (
        <div style={S.debug}>
          {`Glass: ${note} · bend ${BEND}x`}
          <DebugWhere bar={barRef} />
          <canvas id="glass-debug-texture" style={{ display: 'block', width: '100%', height: 48, marginTop: 4, background: '#f0f' }} />
        </div>
      ) : null}
      <nav ref={barRef} style={S.nav} aria-label="Main">
        {/* The bar's glass, which stretches a little while the lens moves. */}
        {/* Its blur is only for the stand-in: under the live glass it would be redone on every frame of the stretch. */}
        {liveGlass ? (
          <>
            <LiveGlassFilter id={`${fid}b`} w={width} h={TAB_PILL} map={liveMaps.bar} k={glassK(TAB_PILL)[0]} spec={SPEC} />
            <LiveGlassFilter id={`${fid}p`} w={tabW} h={PILL_H} map={liveMaps.pill} k={glassK(PILL_H)[0]} />
          </>
        ) : null}
        <div ref={barBgRef} style={liveGlass ? { ...S.bar, backdropFilter: `url(#${fid}b)`, WebkitBackdropFilter: `url(#${fid}b)` } : barLive ? { ...S.bar, backdropFilter: 'none', WebkitBackdropFilter: 'none' } : S.bar}>
          <canvas ref={barCv} aria-hidden style={{ ...S.cv, opacity: barLive ? 1 : 0 }} />
          <div ref={bloomRef} aria-hidden style={{ ...S.bloom, width: width * 3, background: bloomFill(width, tabW) }} />
          <div style={S.rim} />
        </div>
        {/* Every tab in its plain look. Under the lens they're hidden by it. */}
        <div style={S.row}>
          {TABS.map(({ href, label, Icon }, i) => {
            const on = i === index;
            // At rest the selected look above stands for this tab, and the two mustn't double up.
            const under = on && !moving;
            return (
              // Screens, not panels: buttons in the nav, the current one marked as the page (WCAG
              // 1.3.1: role="tab" outside a tablist read as a broken group).
              <button
                key={href}
                type="button"
                aria-current={on ? 'page' : undefined}
                // Always named: the current tab hides its own label for the lens to draw, which hid
                // it from screen readers too ("button, current page", WCAG 4.1.2).
                aria-label={href === '/paycheck' && todo ? `${label}, ${todo} need${todo === 1 ? 's' : ''} you` : label}
                onPointerDown={() => (downAt.current = performance.now())}
                onClick={() => go(i, href)}
                style={S.tab}
              >
                <span style={{ ...S.iconBox, visibility: under ? 'hidden' : undefined }}>
                  <Icon on={false} c={color.ink} />
                </span>
                <span style={{ ...S.label, visibility: under ? 'hidden' : undefined }}>{label}</span>
              </button>
            );
          })}
        </div>
        {/* The pill, and the lens it lifts into. Its canvas has room round the bar to stand out. */}
        <div ref={lensBoxRef} aria-hidden style={S.lensBox}>
          <div ref={standRef} style={{ ...S.stand, opacity: pillLive ? 0 : 1, ...(liveGlass && !moving ? { backdropFilter: `url(#${fid}p)`, WebkitBackdropFilter: `url(#${fid}p)` } : null) }}>
            <div ref={standFillRef} style={S.standFill} />
          </div>
          <canvas ref={pillCv} style={{ ...S.lensCv, width: tabW || 0, opacity: pillLive ? 1 : 0, ...(liveGlass ? { transition: 'none' } : null) }} />
        </div>
        {/* Every tab in its selected look, shown only inside the lens: colour comes on as it passes. */}
        <div ref={selRef} aria-hidden style={pillLive && tabsIn ? { ...S.selBox, visibility: 'hidden' } : S.selBox}>
          <div style={S.selRow}>
            {TABS.map(({ href, label, Icon }) => (
              <span key={href} style={S.tab}>
                <span style={S.iconBox}>
                  <Icon on c={color.tabOn} />
                </span>
                <span data-tab-label style={S.label}>
                  {label}
                </span>
              </span>
            ))}
          </div>
        </div>
        {/* The count stays on top of both looks. It's in the tab's name ("Claims, 1 needs you"), so
            the badge itself is hidden: its digit ahead of "Claims" made the visible text read
            "1Claims" (WCAG 2.5.3). */}
        <div aria-hidden style={S.badgeRow}>
          {TABS.map(({ href, label, Icon }) => (
            <span key={href} style={S.tab}>
              <span style={{ ...S.iconBox, visibility: 'hidden' }}>
                <Icon on={false} c={color.ink} />
                {href === '/paycheck' ? <TabBadge count={todo} /> : null}
              </span>
              <span style={{ ...S.label, visibility: 'hidden' }}>{label}</span>
            </span>
          ))}
        </div>
      </nav>
    </div>
  );
}

/**
 * The Claims count, popping in, out and on each change, as iOS tab badges do (Edward, 6 Dec: it
 * appeared and went with no motion). Scale from 0.5 on a slight overshoot; out to 0.5 and gone.
 * Under Reduce Motion it just shows and hides.
 */
function TabBadge({ count }: { count: number }) {
  const el = useRef<HTMLSpanElement>(null);
  // The count as last drawn, the number to show (kept while it shrinks away), and what to play.
  const [last, setLast] = useState(count);
  const [num, setNum] = useState(count);
  const [play, setPlay] = useState<'in' | 'bump' | 'out' | null>(null);
  if (count !== last) {
    setLast(count);
    if (count) setNum(count);
    setPlay(count ? (last ? 'bump' : 'in') : 'out');
  }
  useLayoutEffect(() => {
    const node = el.current;
    if (!play || !node) return;
    node.getAnimations().forEach((x) => x.cancel());
    const still = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (play === 'out') {
      if (still || !node.animate) return void setPlay(null);
      const run = node.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(0.5)', opacity: 0 }], { duration: 200, easing: 'ease-in', fill: 'forwards' });
      run.onfinish = () => setPlay(null);
      return;
    }
    if (!still && node.animate) {
      node.animate(
        play === 'bump'
          ? [{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }]
          : [{ transform: 'scale(0.5)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }],
        { duration: play === 'bump' ? 280 : 320, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' },
      );
    }
  }, [play, last]);
  if (!count && play !== 'out') return null;
  return (
    <span ref={el} style={{ ...S.badgeAt, visibility: 'visible' }}>
      <span aria-hidden style={S.badge}>{num > 9 ? '9+' : num}</span>
    </span>
  );
}

const S: Record<string, CSSProperties> = {
  wrap: { position: 'absolute', left: 20, right: 20, pointerEvents: 'none' },
  debug: { position: 'absolute', bottom: TAB_PILL + 8, left: 0, right: 0, textAlign: 'center', fontSize: 12, color: color.ink, background: 'rgba(255,255,255,0.9)', borderRadius: 8, padding: 4 },
  nav: { position: 'relative', height: TAB_PILL, pointerEvents: 'auto' },
  // Stand-in glass while things move: the same tint over the page, frosted the same.
  bar: {
    position: 'absolute',
    inset: 0,
    borderRadius: TAB_PILL / 2,
    overflow: 'hidden',
    ...GLASS_STANDIN,
    // No dark hairline round the bar. The selection pill sits 4pt inside it, so the hairline and
    // the 4pt of bright bar between them drew a ring round the pill, read as a stroke. The bar
    // floats over scrolling content and is held apart by its lift and blur; cards keep the
    // hairline, where it's their edge against the canvas.
    boxShadow: glassLift,
    willChange: 'transform',
  },
  cv: { position: 'absolute', inset: 0, width: '100%', height: '100%', transition: 'opacity 120ms', pointerEvents: 'none' },
  rim: {
    position: 'absolute',
    inset: 0,
    borderRadius: TAB_PILL / 2,
    pointerEvents: 'none',
    boxShadow: GLASS_RIM,
  },
  // Three bar-widths wide, its middle on the lens: slid with transform, never re-laid out.
  bloom: { position: 'absolute', left: 0, top: 0, bottom: 0, opacity: 0, pointerEvents: 'none', willChange: 'transform, opacity' },
  lensBox: { position: 'absolute', left: -ROOM, top: -ROOM, right: -ROOM, bottom: -ROOM, pointerEvents: 'none' },
  stand: { position: 'absolute', left: 0, top: 0, width: 0, height: 0, overflow: 'hidden' },
  lensCv: { position: 'absolute', left: 0, top: 0, height: LENS_CV_H, transition: 'opacity 120ms', pointerEvents: 'none', willChange: 'transform' },
  standFill: { position: 'absolute', inset: 0, background: PILL_TINT },
  selBox: { position: 'absolute', left: -ROOM, top: -ROOM, right: -ROOM, bottom: -ROOM, pointerEvents: 'none' },
  selRow: { position: 'absolute', inset: ROOM, display: 'flex', padding: PAD },
  badgeRow: { position: 'absolute', inset: 0, display: 'flex', padding: PAD, pointerEvents: 'none' },
  row: { position: 'absolute', inset: 0, display: 'flex', padding: PAD },
  tab: {
    flex: 1,
    height: PILL_H,
    border: 0,
    background: 'transparent',
    padding: 0,
    cursor: 'pointer',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  // RN line heights are px; in CSS a bare number would be a multiplier.
  label: { ...(type.labelTab as CSSProperties), lineHeight: `${type.labelTab.lineHeight}px`, color: color.ink },
  iconBox: { position: 'relative', display: 'flex' },
  // iOS's tab badge: a count on the icon's top right, in the app's flag red (what needs you).
  badgeAt: { position: 'absolute', top: -5, left: 14 },
  badge: {
    display: 'block',
    minWidth: 18,
    height: 18,
    padding: '0 5px',
    boxSizing: 'border-box',
    borderRadius: 9,
    background: color.flag,
    color: color.onFlag,
    fontFamily: fontFamily.semibold,
    fontSize: 12,
    lineHeight: '18px',
    textAlign: 'center',
    fontVariantNumeric: 'tabular-nums',
  },
};

/**
 * ?glass=debug only: where the page is right now, twice a second, to find why the glass shows
 * the plain colour on a phone (Edward, 5 Dec: Today, with the page sitting low under the status bar).
 */
function DebugWhere({ bar }: { bar: React.RefObject<HTMLElement | null> }) {
  const [line, setLine] = useState('');
  useEffect(() => {
    const id = setInterval(() => {
      const b = bar.current;
      const sc = b ? scrollerUnder(b) : null;
      const c = sc?.firstElementChild as HTMLElement | null;
      const vv = window.visualViewport;
      const w = pictureWait();
      setLine(
        `scroll ${sc ? Math.round(sc.scrollTop) : '-'} · content top ${c ? Math.round(c.getBoundingClientRect().top) : '-'} · ` +
          `win ${Math.round(window.scrollY)} · vv ${vv ? `${Math.round(vv.offsetTop)}/${Math.round(vv.height)}` : '-'} · ` +
          `inner ${window.innerHeight} · quiet ${w.quiet}ms · moving ${w.moving}ms`,
      );
    }, 500);
    return () => clearInterval(id);
  }, [bar]);
  return <div>{line}</div>;
}
