import { createContext, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, Platform, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { isOpen, needsYou, stageWords, type Claim } from '../logic/claims';
import { clock, clockBare, dur, money, rateShort } from '../logic/format';
import { placeOf, watchedStop } from '../logic/state';
import { applyFix, dockTimeline, orderDraft, stopCalc, stopTime, type FixDraft } from '../logic/stop';
import { useStore } from '../state/AppStore';
import { currentClaimId } from '../state/currentClaim';
import { useClaims } from '../state/useClaims';
import { useNow } from '../state/useNow';
import { color, radius, type } from '../theme/tokens';
import { LinearGradient } from 'expo-linear-gradient';
import { RollText } from './RollText';
import { TopBlur } from './TopBlur';
import { GlowCard } from './Slab';
import { TimelineEventRow } from './Timeline';
import { ChevronDown, CloseIcon } from './Icons';
import { Button, Gap, T } from './ui';

/**
 * Docket on Apple Watch, beside the phone in the laptop frame: the same store, so a tap on either
 * shows on both, as the watch app and the iPhone app share one stop.
 *
 * Docket's design system, not a watch look of its own: its type tokens, its Button, its liquid
 * timeline rows (TimelineEventRow, with their flow and pour), its lit GlowCard for money, its
 * rolling figures and its colours. Sized to watchOS:
 * - Screen: Series 11 46mm, 208 x 248 pt (416 x 496 px), drawn 1 pt to 1 px beside the 393 pt
 *   phone, about true to size (both near 6 pt a millimetre).
 * - Text: no token under 13 (watchOS minimum 12).
 * - Layout: a vertical page view the Digital Crown scrolls, its page dots by the Crown; a page
 *   taller than the screen scrolls first, then the Crown moves on. The page's title top left, the
 *   time top right. Black behind everything: on the watch's OLED it melts into the bezel, where
 *   the phone's #151515 would show the screen's edge as a grey frame.
 * - One button a page: a watch is for one quick action.
 * Sending a claim stays on the iPhone: it attaches the claim sheet and opens your text app.
 */
const W = 208;
const H = 248;
const PAD = 12;
const TOP = 40;
// The title row: from 12 to 40, its middle at 26. The blur and shade run from the top edge to
// 20 below the row (the phone's runs 32 below its 52-pt bar); the solid top fade covers the
// strip above the row, then eases off over 13 (the phone's 24, at the watch's 208 of 393 wide).
const ROW_TOP = 12;
const ROW_MID = 26;
const BLUR_H = TOP + 20;
const TOP_FADE = 13;
const PAGES = 2;
// How tall the title row really is: TOP, unless the reader's own text spacing (WCAG 1.4.12) wraps
// the title to a second line; then every page starts that much lower, so nothing sits under it.
const TitleH = createContext(TOP);
const DOTS_TOP = H / 2 - 22;

export const WATCH = { width: W, height: H } as const;

const web = Platform.OS === 'web';
// The small lines in a lit card. The phone's sub grey (68% white) fell to 4.48:1 where the
// card's lime glow is brightest, on the watch's tighter card; 80% white holds 4.5:1 over all of
// it (WCAG 1.4.3, measured from the rendered pixels).
const ON_GLOW = 'rgba(255,255,255,0.8)';

export function WatchFace() {
  const { s } = useStore();
  const [page, setPage] = useState(0);
  const scroll = useRef<ScrollViewInstance | null>(null);
  const go = (p: number) => scroll.current?.scrollTo({ y: p * H, animated: true });
  const screen = useRef<ComponentRef<typeof View>>(null);
  useCrownWheel(screen);
  useFocusRings();
  // The blur under the title shows only while something is under it, as the phone's shows once
  // its title is kept: while a page's own list is scrolled up, or while the Crown is moving
  // between pages. At rest at the top of a page, the first line sits clear below the title.
  const [blurIn] = useState(() => new Animated.Value(0));
  const [titleH, setTitleH] = useState(TOP);
  const [editing, setEditing] = useState<EditKey | null>(null);
  const under = useRef({ pager: false, inner: [0, 0] as number[], on: false });
  const pageNow = useRef(0);
  const updateBlur = () => {
    const u = under.current;
    const on = u.pager || (u.inner[pageNow.current] ?? 0) > 2;
    if (on === u.on) return;
    u.on = on;
    Animated.timing(blurIn, { toValue: on ? 1 : 0, duration: 160, useNativeDriver: false }).start();
  };
  const onInner = (i: number, y: number) => {
    under.current.inner[i] = y;
    updateBlur();
  };
  const atStop = s.stop.phase !== 'idle';
  // The title says what the page is: the stop's place (short, so it fits by the time), or Claims
  // (the phone tab's).
  const titles = [atStop ? placeOf(s.load).short : 'Today', 'Claims'];
  return (
    // The case's continuous corners clip everything inside it, clicks included, so the Crown and
    // side button sit beside it in an unclipped wrapper; before, the Crown could barely be clicked.
    <View style={styles.watch} role="group" aria-label="Docket on Apple Watch" {...({ dataSet: { watchCase: '1' } } as object)}>
      <View style={styles.case}>
        <View ref={screen} style={styles.screen} {...({ dataSet: { watchScreen: '1' } } as object)}>
          {/* First in reading order, so a screen reader hears the title and time before the page;
              it's positioned over the pages, so where it sits in the tree doesn't move it. */}
          {/* While the picker is up, what's under it is hidden from screen readers too, as a sheet's
              page is (it's the only thing on the screen). */}
          <View aria-hidden={!!editing} style={StyleSheet.absoluteFill} pointerEvents="box-none">
          <Header title={titles[page] ?? titles[0]} blurIn={blurIn} onHeight={(h) => setTitleH(Math.max(TOP, Math.ceil(h)))} />
          <ScrollView
            ref={scroll}
            pagingEnabled
            showsVerticalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={(e) => {
              const y = e.nativeEvent.contentOffset.y;
              const p = Math.round(y / H);
              pageNow.current = p;
              setPage(p);
              under.current.pager = Math.abs(y - p * H) > 1;
              updateBlur();
            }}
            style={{ width: W, height: H }}
          >
            <TitleH.Provider value={titleH}>
              <EditTime.Provider value={setEditing}>
                <Page tall index={0} label={titles[0]} onY={onInner}>
                  <Today />
                </Page>
                <Page tall index={1} label={titles[1]} onY={onInner}>
                  <ClaimsPage />
                </Page>
              </EditTime.Provider>
            </TitleH.Provider>
          </ScrollView>
          <Dots page={page} n={titles.length} go={go} />
          </View>
          {/* Over everything on the screen, as a watchOS sheet: the stop can't scroll under it. */}
          {editing ? <TimePicker k={editing} onClose={() => setEditing(null)} /> : null}
        </View>
      </View>
      <View pointerEvents="none" style={styles.ring} {...({ dataSet: { watchRing: '1' } } as object)} />
      {/* The Digital Crown and the side button: pressing the Crown goes back to the first page. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Digital Crown: back to the first page"
        onPress={() => go(0)}
        style={styles.crown}
        {...({ dataSet: { watchCrown: '1' } } as object)}
      />
      <View style={styles.side} />
    </View>
  );
}

/**
 * A mouse wheel or trackpad over the watch turns it like the Digital Crown. The pages snap, and
 * one wheel notch (about 100 px) is under half a page, so on its own it snapped straight back and
 * the watch never moved. Now a page taller than the screen scrolls first; at its end (or on a
 * one-screen page), one turn moves one page, as a Crown turn does. One page per gesture: a
 * trackpad's coast doesn't skip pages. The keyboard and focus are handled here too (below).
 * Web only: on a device it's the finger and the Crown.
 */
/**
 * Where keyboard focus is, on the watch (WCAG 2.4.7). The browser's own ring was near-black on the
 * black screen, and a page's ring was clipped by the screen's corners, so neither showed. A
 * focused page rings the whole screen, 2pt out, with a ring of the screen's own shape (the
 * screen's squircle clips an outline of its own). A button gets a white ring 1pt out; the text
 * button under a pill gets it 4pt inside its own edge, so the two rings never touch. The Crown,
 * on the light page, gets a dark one. Keyboard only (:focus-visible): a click draws nothing.
 */
const FOCUS_CSS = `
[data-watch-page]:focus-visible { outline: none; }
[data-watch-ring] { opacity: 0; }
[data-watch-case]:has([data-watch-page]:focus-visible) [data-watch-ring] { opacity: 1; }
[data-watch-screen] [role="button"]:focus-visible { outline: 2px solid #FFFFFF; outline-offset: 1px; }
[data-watch-text-btn] [role="button"]:focus-visible { outline-offset: -4px; }
[data-watch-crown]:focus-visible { outline: 2px solid #1C1C1C; outline-offset: 2px; }
`;
function useFocusRings() {
  useEffect(() => {
    if (Platform.OS !== 'web' || document.getElementById('watch-focus')) return;
    const s = document.createElement('style');
    s.id = 'watch-focus';
    s.textContent = FOCUS_CSS;
    document.head.appendChild(s);
  }, []);
}

function useCrownWheel(screen: React.RefObject<ComponentRef<typeof View> | null>) {
  useEffect(() => {
    const el = screen.current as unknown as HTMLElement | null;
    if (Platform.OS !== 'web' || !el) return;
    let acc = 0;
    let last = 0;
    let locked = false;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return;
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * H : e.deltaY;
      const t = performance.now();
      if (t - last > 180) {
        locked = false;
        acc = 0;
      }
      last = t;
      // The page's own scroll, if it has room in that direction: let the browser scroll it.
      // The pager is the first scroll area; then each page's own scroll, in page order, so page
      // n's is scrollers[n + 1].
      const scrollers = [...el.querySelectorAll('div')].filter((d) => ['auto', 'scroll'].includes(getComputedStyle(d).overflowY));
      const pager = scrollers[0];
      if (!pager) return;
      const at = Math.round(pager.scrollTop / H);
      const inner = scrollers[at + 1];
      if (inner && inner.scrollHeight > inner.clientHeight + 1) {
        const room = dy > 0 ? inner.scrollTop + inner.clientHeight < inner.scrollHeight - 1 : inner.scrollTop > 0;
        if (room && !locked) return;
      }
      e.preventDefault();
      if (locked) return;
      acc += dy;
      if (Math.abs(acc) < 24) return;
      const next = Math.min(PAGES - 1, Math.max(0, at + Math.sign(acc)));
      locked = true;
      acc = 0;
      // The browser's own scrollTo: React Native Web replaces the node's with its ({ x, y }) one.
      if (next !== at) (HTMLElement.prototype.scrollTo as (o: ScrollToOptions) => void).call(pager, { top: next * H, behavior: 'smooth' });
    };
    // The keyboard, the same way (WCAG 2.1.1). Each page is a Tab stop; the arrow and page keys
    // scroll it, and at its end turn to the next page and move focus there, as the Crown would.
    // Home and End go to the first and last page.
    const onKey = (e: KeyboardEvent) => {
      const dir = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1, Home: -9, End: 9 }[e.key];
      if (!dir || e.altKey || e.ctrlKey || e.metaKey) return;
      const scrollers = [...el.querySelectorAll('div')].filter((d) => ['auto', 'scroll'].includes(getComputedStyle(d).overflowY));
      const pager = scrollers[0];
      if (!pager) return;
      const at = Math.round(pager.scrollTop / H);
      const inner = scrollers[at + 1];
      if (Math.abs(dir) === 1 && inner && document.activeElement === inner) {
        const room = dir > 0 ? inner.scrollTop + inner.clientHeight < inner.scrollHeight - 1 : inner.scrollTop > 0;
        if (room) return; // the browser scrolls the page
      }
      const next = Math.min(PAGES - 1, Math.max(0, at + dir));
      e.preventDefault();
      if (next === at) return;
      (HTMLElement.prototype.scrollTo as (o: ScrollToOptions) => void).call(pager, { top: next * H, behavior: 'smooth' });
      scrollers[next + 1]?.focus({ preventScroll: true });
    };
    // A button that goes once it's pressed ("Yes, count it", "I checked in", "Done") took the
    // keyboard focus with it, back to the top of the document (WCAG 2.4.3). Now focus stays on the
    // watch, on the page you're on.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onFocusOut = (e: FocusEvent) => {
      const left = e.target as HTMLElement;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (left.isConnected || (document.activeElement && document.activeElement !== document.body)) return;
        const pager = [...el.querySelectorAll('div')].find((d) => ['auto', 'scroll'].includes(getComputedStyle(d).overflowY));
        const pages = el.querySelectorAll<HTMLElement>('[data-watch-page]');
        pages[pager ? Math.round(pager.scrollTop / H) : 0]?.focus({ preventScroll: true });
      }, 60);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('keydown', onKey);
    el.addEventListener('focusout', onFocusOut);
    return () => {
      clearTimeout(timer);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('keydown', onKey);
      el.removeEventListener('focusout', onFocusOut);
    };
  }, [screen]);
}

/** A page: the screen's height. `tall`: its own scroll, for content longer than the screen. */
function Page({ children, tall, index = 0, label, onY }: { children: ReactNode; tall?: boolean; index?: number; label?: string; onY?: (i: number, y: number) => void }) {
  const top = useContext(TitleH) + 4;
  if (!tall) return <View style={[styles.page, styles.pagePad, { paddingTop: top }]}>{children}</View>;
  return (
    <View style={styles.page}>
      {/* A keyboard stop of its own (WCAG 2.1.1): Tab reaches each page, named by its title, and
          the arrow keys scroll it, then turn to the next page at its end, as the Crown does. */}
      <ScrollView
        {...({ dataSet: { watchPage: '1' } } as object)}
        tabIndex={0}
        role="group"
        aria-label={label}
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onY ? (e) => onY(index, e.nativeEvent.contentOffset.y) : undefined}
        contentContainerStyle={[styles.pagePadTall, { paddingTop: top }]}
      >
        {children}
      </ScrollView>
    </View>
  );
}

function Header({ title, blurIn, onHeight }: { title: string; blurIn: Animated.Value; onHeight: (h: number) => void }) {
  const { s } = useStore();
  return (
    <>
      {/* The phone's kept-title edge, at the watch's size (Edward, Dec 17: "like how I do the
          headers on mobile"): what scrolls up under the title row blurs more the higher it goes,
          with the phone's dark shade over it, nearly solid above the row, about half at its
          middle, gone below it. Under that, the phone's top fade: solid above the row, then
          easing off. Black, the watch's background, where the phone uses its canvas. */}
      <TopBlur height={BLUR_H} statusBottom={ROW_TOP} titleMiddle={ROW_MID} tint="#000000" shown={blurIn} />
      <LinearGradient
        pointerEvents="none"
        colors={['#000000', '#000000', 'rgba(0,0,0,0)']}
        locations={[0, ROW_TOP / (ROW_TOP + TOP_FADE), 1]}
        style={[styles.topFade, { height: ROW_TOP + TOP_FADE }]}
      />
      <View style={styles.header} pointerEvents="none" onLayout={(e) => onHeight(e.nativeEvent.layout.height)}>
        {/* Not cut to one line: with bigger text spacing "Harbor Foods" ended in "…" (WCAG 1.4.12). */}
        <Text style={[type.bodyStrong, styles.title]}>
          {title}
        </Text>
        <Text style={[type.bodyStrong, styles.tabular, { color: color.ink }]}>{clockBare(s.now)}</Text>
      </View>
    </>
  );
}

/**
 * The page dots by the Crown, as watchOS shows a vertical page view. A click on one turns to that
 * page: the one way a mouse with no wheel can reach Claims (WCAG 2.5.7), since the pages scroll
 * with no bar. The dots are drawn as before; over them, each has a 24-by-24 target (WCAG 2.5.8),
 * meeting at the middle of the gap between the dots. Keyboard users have the pages themselves as
 * stops, so the dots aren't Tab stops too.
 */
function Dots({ page, n, go }: { page: number; n: number; go: (p: number) => void }) {
  // Where the gap between the two dots is: under the first dot (tall when it's the current one).
  const split = DOTS_TOP + (page === 0 ? 9 : 4) + 2.5;
  return (
    <>
      <View style={styles.dots} pointerEvents="none">
        {Array.from({ length: n }, (_, i) => (
          <View key={i} style={[styles.dot, i === page && styles.dotOn]} />
        ))}
      </View>
      {Array.from({ length: n }, (_, i) => (
        <Pressable
          key={i}
          accessibilityRole="button"
          accessibilityLabel={`Page ${i + 1} of ${n}`}
          accessibilityState={{ selected: i === page }}
          focusable={false}
          onPress={() => go(i)}
          style={[styles.dotHit, { top: i === 0 ? split - 24 : split }]}
        />
      ))}
    </>
  );
}

/* ---------- page 1: the stop, as Today ---------- */

/**
 * At the dock, the stop's figure with its timeline under it, as Today on the phone, so the top
 * of the timeline peeks in at the bottom of the screen and says there's more to scroll to (Edward,
 * Dec 17). Anything else fills the screen, its button at the bottom, nothing under it.
 */
function Today() {
  const { s } = useStore();
  // A one-screen state fills the screen below the title, less the bottom margin, so its button
  // sits at the bottom.
  const fillH = H - useContext(TitleH) - 4 - 14;
  if (s.stop.phase === 'dock') {
    return (
      <View>
        <AtTheDock />
        <Gap h={16} />
        {/* Lit as on the phone, where it's the card you open to fix a time. Its top peeks in at the
            bottom of the screen, so you know there's more under the figure. */}
        <GlowCard style={styles.timesCard}>
          <T v="bodyStrong">Your times</T>
          <Gap h={12} />
          <TimesList />
        </GlowCard>
      </View>
    );
  }
  return (
    <View style={{ minHeight: fillH }}>
      <Now />
    </View>
  );
}

function Now() {
  const { s, a } = useStore();
  const st = s.stop;

  if (st.phase === 'arriving') {
    // The phone's arrival sheet, in its words, with its two answers.
    return (
      <View style={styles.fill}>
        <T v="bodyStrong">Loading or unloading?</T>
        <Gap h={4} />
        <T v="bodySmall">{`Counts from ${clock(st.arrive ?? s.now)}`}</T>
        <View style={styles.fill} />
        <Button label="Yes, count it" small onPress={() => { a.hideArrival(null); a.confirmArrival(); }} />
        <View {...({ dataSet: { watchTextBtn: '1' } } as object)}>
          <Button label="Not a stop" variant="text" small style={styles.textBtn} onPress={a.cancelArrival} />
        </View>
      </View>
    );
  }

  if (st.phase === 'dock') return <AtTheDock />;
  if (st.phase === 'left' || st.phase === 'logged') return <Finished />;

  // Between stops: Today's no-stop states, headline and one line, as on the phone.
  const next = watchedStop(s.load);
  if (next) {
    return (
      <View style={styles.fill}>
        <T v="bodyTiny">Next stop</T>
        <Gap h={4} />
        <T v="bodyStrong">{next.name}</T>
        <T v="bodySmall">
          {`${next.kind}, appointment ${clock(next.at)}`}
        </T>
        <View style={styles.fill} />
        <Button label="I’m here" small onPress={() => a.arriveNow()} />
      </View>
    );
  }
  // Today's rule and words. Turning location on and adding a load happen on the iPhone, so the
  // watch says where instead of showing the phone's buttons.
  const watching = s.location === 'always' && s.rules.start !== 'appt';
  const off = s.location == null;
  return (
    <View style={styles.fill}>
      <T v="bodyStrong">{watching ? 'Watching for your next stop' : off ? 'Location is off' : 'No stop right now'}</T>
      {watching ? null : (
        <>
          <Gap h={6} />
          <T v="bodySmall">{off ? 'Turn it on in Docket on your iPhone.' : 'Add today’s load on your iPhone.'}</T>
        </>
      )}
    </View>
  );
}

/**
 * At the dock, centred as on the phone. Free time: how long you've waited (rolling digits, units
 * smaller) and when detention starts. Detention: the money in the lit card, the phone's lime for
 * paid, with the wait under it.
 */
function AtTheDock() {
  const { s, a } = useStore();
  const st = s.stop;
  const c = stopCalc(st, s.now, s.rules);
  const at = stopTime(st, s.now);
  const paid = s.now >= c.freeEnd;
  const waited = s.now - (st.arrive ?? s.now);
  const canCheckIn = dockTimeline(st, s.now, s.rules).some((e) => e.canCheckIn);
  return (
    <View>
      {/* The live figure plain on black, as the phone's Today and Apple's own Workout show a live
          number: no card round it, since on the watch a card reads as something to tap (Edward,
          18 Dec). The lime goes on Your times below, which you can tap. */}
      {paid ? (
        <View
          accessible
          accessibilityRole="timer"
          accessibilityLabel={`Detention since ${at(c.freeEnd)} at ${rateShort(s.rules.rate)}: ${money(c.owed)} so far. Waited ${dur(waited)}.`}
          style={[styles.centre, styles.freeFigure]}
        >
          <T v="bodySmall">{`Since ${at(c.freeEnd)} · ${rateShort(s.rules.rate)}`}</T>
          <Gap h={2} />
          <Money v={c.owed} />
          <Gap h={6} />
          <T v="bodySmall">{`Waited ${dur(waited)}`}</T>
        </View>
      ) : (
        <View
          accessible
          accessibilityRole="timer"
          accessibilityLabel={`Waited ${dur(waited)}. Detention starts ${at(c.freeEnd)}.`}
          style={[styles.centre, styles.freeFigure]}
        >
          <T v="bodySmall">Waited</T>
          <Gap h={6} />
          <WaitFigure min={waited} />
          <Gap h={12} />
          <T v="bodySmall">{`Detention starts ${at(c.freeEnd)}`}</T>
        </View>
      )}
      {canCheckIn || st.live ? <Gap h={10} /> : null}
      {canCheckIn ? <Button label="I checked in" small onPress={a.checkIn} /> : st.live ? <Button label="I left" small onPress={() => a.leave()} /> : null}
    </View>
  );
}

/** "1h 12m" as Today sets it: the digits roll, the units smaller on their baseline. */
/**
 * A big figure that never runs past the edge. As designed, "$32.33" reaches into the card's 14pt
 * padding on each side, and that's how it should look. With the reader's own wider letter spacing
 * (WCAG 1.4.12) it ran past the card itself and lost its "$", so only a figure wider than the
 * room plus that 14 each side is scaled down, the whole figure kept. At normal spacing nothing
 * changes size.
 */
const FIT_BLEED = 14;
function Fit({ children }: { children: ReactNode }) {
  const [room, setRoom] = useState(0);
  const [w, setW] = useState(0);
  const max = room + FIT_BLEED * 2;
  const k = room && w > max ? max / w : 1;
  return (
    <View style={styles.fit} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
      <View style={k < 1 ? { transform: [{ scale: k }] } : undefined} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {children}
      </View>
    </View>
  );
}

function WaitFigure({ min }: { min: number }) {
  const m = Math.max(0, Math.floor(min));
  const h = Math.floor(m / 60);
  const mm = h ? String(m % 60).padStart(2, '0') : String(m);
  const digits = [type.numberL, styles.tabular, { color: color.ink }];
  return (
    <Fit>
      <View style={styles.figureRow}>
        {h ? (
          <>
            <RollText text={String(h)} style={digits} />
            <Text style={styles.unit}>h </Text>
          </>
        ) : null}
        <RollText text={mm} style={digits} />
        <Text style={styles.unit}>m</Text>
      </View>
    </Fit>
  );
}

/**
 * Money in the lit card, rolling as on the phone, at Number/L, or Number/M from $1,000 up: the
 * card's inside is 156 wide, and "$1,234.56" at 48 is wider. `small`: Number/M always.
 */
function Money({ v, small }: { v: number; small?: boolean }) {
  const text = money(v);
  const big = !small && text.length <= 7;
  return (
    <Fit>
      <RollText text={text} style={[big ? type.numberL : type.numberM, styles.tabular, styles.ink]} />
    </Fit>
  );
}

/** Just left: the amount in the lit card, as the phone's summary, and what's next, on the iPhone. */
function Finished() {
  const { s, a } = useStore();
  const st = s.stop;
  const c = stopCalc(st, s.now, s.rules);
  const at = stopTime(st, s.now);
  const id = currentClaimId(s);
  const claim = useClaims().find((x) => x.id === id);
  const nothing = c.owed <= 0;
  const next =
    st.phase === 'left'
      ? nothing
        ? null
        : 'Add your BOL on your iPhone.'
      : claim?.stage === 'unsent'
        ? 'Send the claim from your iPhone.'
        : claim
          ? `${stageWords(claim).note}.`
          : null;
  return (
    <View style={styles.fill}>
      <GlowCard tone={nothing ? 'plain' : 'lit'} style={styles.amountCard}>
        <View style={styles.centre}>
          <T v="bodySmall" c={nothing ? undefined : ON_GLOW}>{nothing ? 'Done inside free time' : 'Detention owed'}</T>
          <Money v={c.owed} />
          <T v="bodySmall" c={nothing ? undefined : ON_GLOW}>{`${at(st.arrive ?? s.now)} – ${at(st.leave ?? s.now)}`}</T>
        </View>
      </GlowCard>
      {next ? (
        <>
          <Gap h={10} />
          <T v="bodySmall" style={styles.centreText}>
            {next}
          </T>
        </>
      ) : null}
      <View style={styles.fill} />
      {st.phase === 'left' && nothing ? <Button label="Done" small onPress={a.finishStop} /> : null}
    </View>
  );
}

/* ---------- the stop's timeline, under the figure ---------- */

/** The two times you can change, as on the phone: when you pulled in and when you checked in. */
type EditKey = 'arrive' | 'checkin';
const EditTime = createContext<(k: EditKey) => void>(() => {});

/**
 * The phone's own timeline rows: the liquid rail, the lit step, the flow and pour when a step is
 * done. A time you can change sits under its title in a grey pill, the phone's time pill, and
 * opens the Crown picker; the others are plain text. "I checked in" is the button above, so the
 * row doesn't repeat it.
 */
function TimesList() {
  const { s } = useStore();
  const edit = useContext(EditTime);
  const events = dockTimeline(s.stop, s.now, s.rules);
  return (
    <View>
      {events.map(({ canCheckIn: _c, time, ...e }, i) => {
        const k: EditKey | null = e.state !== 'done' ? null : e.icon === 'pin' ? 'arrive' : e.icon === 'check' ? 'checkin' : null;
        return (
          <TimelineEventRow
            key={e.title}
            {...e}
            detail={time}
            below={k && time ? <TimeChip text={time} label={`${e.title}, ${time}`} onPress={() => edit(k)} /> : undefined}
            above={i > 0 && events[i - 1].segment === 'past'}
          />
        );
      })}
    </View>
  );
}

/** A time you can change: the phone's grey time pill, at the watch's size (28 tall, Apple's least). */
function TimeChip({ text, label, onPress }: { text: string; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Opens a picker to change it"
      onPress={onPress}
      style={({ pressed }) => [styles.chip, pressed && styles.chipOn]}
    >
      {({ pressed }) => <Text style={[type.bodySmall, styles.tabular, { color: pressed ? color.bg : color.ink }]}>{text}</Text>}
    </Pressable>
  );
}

/* ---------- the Crown time picker ---------- */

type Field = 'h' | 'm' | 'ap';
const FIELDS: Field[] = ['h', 'm', 'ap'];

/** One field of a minute-of-day time moved by one, as watchOS's time picker turns: the hour and
 *  minute go round without touching the others; AM/PM swaps the half of the day. */
function stepTime(v: number, f: Field, d: number): number {
  const day = Math.floor(v / 1440) * 1440;
  const m = v - day;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  if (f === 'm') return day + h * 60 + ((mm + d + 60) % 60);
  if (f === 'h') return day + (((h % 12) + d + 12) % 12 + (h >= 12 ? 12 : 0)) * 60 + mm;
  return day + ((h + 12) % 24) * 60 + mm;
}

/**
 * Change a time on the watch, as watchOS sets a time: hour, minute and AM/PM, the one you're on
 * ringed in lime, turned with the Digital Crown. Tap a field to move to it; the chevrons above and
 * below step it with a tap, the keyboard's arrows do too. Under it, what the change does to your
 * pay. Done saves it to the stop, the phone included; ✕ leaves it as it was. Times stay in order
 * as on the phone: you arrive, then check in, and nothing is later than now.
 */
function TimePicker({ k, onClose }: { k: EditKey; onClose: () => void }) {
  const { s, a } = useStore();
  const st = s.stop;
  const [draft, setDraft] = useState<FixDraft>(() => ({ arrive: st.arrive ?? s.now, leave: st.leave ?? null, brk: st.brk || 0, checkin: st.checkin }));
  const [f, setF] = useState<Field>('h');
  const value = (k === 'arrive' ? draft.arrive : draft.checkin) ?? s.now;
  const move = (field: Field, d: number) => setDraft((dr) => orderDraft({ ...dr, [k]: stepTime((k === 'arrive' ? dr.arrive : dr.checkin) ?? s.now, field, d) }, s.now, k));
  const fRef = useRef(f);
  useEffect(() => {
    fRef.current = f;
  }, [f]);
  const root = useRef<ComponentRef<typeof View>>(null);
  const fieldEls = useRef<(ComponentRef<typeof View> | null)[]>([]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = root.current as unknown as HTMLElement | null;
    if (!el) return;
    (fieldEls.current[0] as unknown as HTMLElement | null)?.focus();
    // The Crown: a wheel or trackpad turns the field you're on. A mouse wheel's notch (about 100)
    // is one step, as one of the Crown's detents is; a trackpad's run of small moves adds up, a
    // step for each 40.
    let acc = 0;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (Math.abs(e.deltaY) >= 50) {
        acc = 0;
        move(fRef.current, e.deltaY > 0 ? 1 : -1);
        return;
      }
      acc += e.deltaY;
      while (Math.abs(acc) >= 40) {
        const d = acc > 0 ? 1 : -1;
        acc -= d * 40;
        move(fRef.current, d);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      const i = FIELDS.indexOf(fRef.current);
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') move(fRef.current, e.key === 'ArrowUp' ? 1 : -1);
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        // Focus goes with the ring, so a screen reader says the field you've moved to.
        const j = Math.max(0, Math.min(2, i + (e.key === 'ArrowRight' ? 1 : -1)));
        setF(FIELDS[j]);
        (fieldEls.current[j] as unknown as HTMLElement | null)?.focus();
      }
      else if (e.key === 'Escape') onClose();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('keydown', onKey);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const m = value - Math.floor(value / 1440) * 1440;
  const h24 = Math.floor(m / 60);
  const parts: Record<Field, string> = { h: String(h24 % 12 || 12), m: String(m % 60).padStart(2, '0'), ap: h24 >= 12 ? 'PM' : 'AM' };
  const names: Record<Field, string> = { h: 'Hour', m: 'Minute', ap: 'AM or PM' };
  const at = stopTime(st, s.now);
  const c = stopCalc(applyFix(st, draft), s.now, s.rules);
  const effect = s.now >= c.freeEnd ? `${money(c.owed)} so far` : `Detention starts ${at(c.freeEnd)}`;
  const title = k === 'arrive' ? 'Arrived' : 'Checked in';
  const done = () => {
    if (a.saveTimes(draft)) a.timesSaved();
    onClose();
  };
  return (
    <View ref={root} style={styles.picker} accessibilityViewIsModal role="dialog" aria-label={`Change ${title.toLowerCase()} time`}>
      <View style={styles.pickerHead}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={onClose} hitSlop={4} style={styles.close}>
          <CloseIcon size={13} />
        </Pressable>
        <Text style={[type.bodyStrong, styles.pickerTitle]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[type.bodyStrong, styles.tabular, styles.ink]}>{clockBare(s.now)}</Text>
      </View>
      <View style={styles.fields}>
        {FIELDS.map((x, i) => (
          <View key={x} style={styles.fieldCol}>
            <Pressable accessibilityRole="button" accessibilityLabel={`${names[x]} up`} onPress={() => move(x, 1)} disabled={f !== x} focusable={false} style={[styles.step, f !== x && styles.hide]}>
              <View style={styles.flip}>
                <ChevronDown size={12} c={color.sub} />
              </View>
            </Pressable>
            <Pressable
              ref={(el) => {
                fieldEls.current[i] = el;
              }}
              accessibilityRole="adjustable"
              accessibilityLabel={names[x]}
              accessibilityValue={
                x === 'h'
                  ? { min: 1, max: 12, now: Number(parts.h), text: `${parts.h} o'clock` }
                  : x === 'm'
                    ? { min: 0, max: 59, now: Number(parts.m), text: `${parts.m} minutes` }
                    : { min: 0, max: 1, now: parts.ap === 'PM' ? 1 : 0, text: parts.ap }
              }
              {...(web
                ? {
                    'aria-valuemin': x === 'h' ? 1 : 0,
                    'aria-valuemax': x === 'h' ? 12 : x === 'm' ? 59 : 1,
                    'aria-valuenow': x === 'h' ? Number(parts.h) : x === 'm' ? Number(parts.m) : parts.ap === 'PM' ? 1 : 0,
                    'aria-valuetext': x === 'ap' ? parts.ap : x === 'h' ? `${parts.h} o'clock` : `${parts.m} minutes`,
                  }
                : null)}
              accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
              onAccessibilityAction={(e) => move(x, e.nativeEvent.actionName === 'increment' ? 1 : -1)}
              onFocus={() => setF(x)}
              onPress={() => setF(x)}
              style={[styles.field, x === 'ap' && styles.fieldAp, f === x && styles.fieldOn]}
            >
              <Text style={[x === 'ap' ? type.bodyStrong : type.numberM, styles.tabular, styles.ink]}>{parts[x]}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`${names[x]} down`} onPress={() => move(x, -1)} disabled={f !== x} focusable={false} style={[styles.step, f !== x && styles.hide]}>
              <ChevronDown size={12} c={color.sub} />
            </Pressable>
          </View>
        ))}
      </View>
      <T v="bodySmall" style={styles.centreText}>
        {effect}
      </T>
      <View style={styles.fill} />
      <Button label="Done" small onPress={done} />
    </View>
  );
}

/* ---------- page 2: Claims ---------- */

/**
 * The Claims tab at the watch's size: its always-lit "Still owed to you" card with the open-claims
 * line under the amount, then the same groups in the same order, Needs you and Waiting on pay, each
 * only when it has claims. Paid claims stay on the iPhone (nothing to do with them on a wrist).
 */
function ClaimsPage() {
  const claims = useClaims();
  const now = useNow();
  const open = claims.filter(isOpen);
  const owed = open.reduce((t, c) => t + c.left, 0);
  const mine = open.filter(needsYou);
  const lastSent = (c: Claim) => Math.max(0, ...c.events.filter((e) => e.k === 'sent').map((e) => e.at));
  const waiting = open.filter((c) => !needsYou(c)).sort((x, y) => lastSent(y) - lastSent(x));
  const oldest = open.length ? Math.max(...open.map((c) => Math.floor((now - c.day) / 864e5))) : 0;
  const basis = open.length
    ? open.length === 1
      ? oldest > 1
        ? `Open ${oldest} days`
        : null
      : `${open.length} open claims${oldest > 1 ? ` · oldest ${oldest} days` : ''}`
    : 'Every claim is paid.';
  if (!claims.length) {
    return (
      <View>
        <T v="bodyStrong">No claims yet</T>
      </View>
    );
  }
  return (
    <View>
      <GlowCard style={styles.amountCard}>
        <View style={styles.centre}>
          <T v="bodySmall" c={ON_GLOW}>Still owed to you</T>
          <Money v={owed} small />
          {basis ? <T v="bodySmall" c={ON_GLOW} style={styles.centreText}>{basis}</T> : null}
        </View>
      </GlowCard>
      {mine.length ? (
        <>
          <Gap h={20} />
          <T v="bodyStrong">Needs you</T>
          {mine.map((c) => (
            <ClaimRow key={c.id} c={c} />
          ))}
          <Gap h={8} />
          <T v="bodyTiny">Send claims from your iPhone.</T>
        </>
      ) : null}
      {waiting.length ? (
        <>
          <Gap h={20} />
          <T v="bodyStrong">Waiting on pay</T>
          {waiting.map((c) => (
            <ClaimRow key={c.id} c={c} />
          ))}
        </>
      ) : null}
    </View>
  );
}

/** A claim as a slab row: where, its stage in the phone's words (red when it needs you), what's left. */
function ClaimRow({ c }: { c: Claim }) {
  const w = stageWords(c);
  return (
    <View style={styles.claim} accessible={!web} accessibilityLabel={web ? undefined : `${c.load.name}, ${w.chip}, ${money(c.left)}`}>
      {/* Nothing is cut off: a long place name ("Keystone Cold Storage") or bigger text spacing
          wraps to another line instead of ending in "…" (WCAG 1.4.12). */}
      <T v="bodyStrong">{c.load.name}</T>
      <View style={styles.claimLine}>
        <T v="bodySmall" c={w.tone === 'flag' ? color.flag : color.sub} style={styles.fill}>
          {w.chip}
        </T>
        <T v="bodySmall" c={color.ink} style={styles.tabular}>
          {money(c.left)}
        </T>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  watch: { width: W + 24, height: H + 24 },
  case: {
    width: W + 24,
    height: H + 24,
    padding: 12,
    borderRadius: 64,
    borderCurve: 'continuous',
    backgroundColor: '#1A1A1A',
    boxShadow: '0 0 0 1px #3A3A3A, inset 0 1px 0 rgba(255,255,255,0.12), 0 24px 60px rgba(0,0,0,0.28)',
  },
  // The focus ring round the screen: 2 out from it, then 2 wide, its corners the screen's plus 4.
  ring: { position: 'absolute', left: 8, top: 8, width: W + 8, height: H + 8, borderRadius: 56, borderCurve: 'continuous', borderWidth: 2, borderColor: '#FFFFFF' },
  /** Crown: a cylinder on the right, a third of the way down; the side button under it. */
  crown: {
    position: 'absolute',
    right: -7,
    top: 62,
    width: 9,
    height: 34,
    borderRadius: 3,
    backgroundColor: '#2A2A2A',
    boxShadow: 'inset 0 0 0 1px #444, inset -2px 0 0 #3A3A3A',
    cursor: 'pointer',
  } as object,
  side: { position: 'absolute', right: -3, top: 118, width: 4, height: 52, borderRadius: 2, backgroundColor: '#2A2A2A' },
  screen: { width: W, height: H, borderRadius: 52, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: '#000000' },
  page: { width: W, height: H },
  pagePad: { paddingHorizontal: PAD + 2, paddingBottom: 14 },
  pagePadTall: { paddingHorizontal: PAD + 2, paddingBottom: 40 },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    minHeight: TOP,
    paddingTop: 12,
    paddingHorizontal: PAD + 2,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    zIndex: 5,
  },
  topFade: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 4 },
  title: { flexShrink: 1, color: color.ink },
  dots: { position: 'absolute', right: 4, top: DOTS_TOP, gap: 5, alignItems: 'center' },
  // A dot's target: 24 square, centred across the 4-wide dots (right 4 + 2 - 12).
  dotHit: { position: 'absolute', right: -6, width: 24, height: 24 },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: color.track },
  dotOn: { height: 9, backgroundColor: color.ink },
  fill: { flex: 1 },
  centre: { alignItems: 'center' },
  centreText: { textAlign: 'center' },
  ink: { color: color.ink },
  freeFigure: { paddingTop: 4 },
  tabular: { fontVariant: ['tabular-nums'] },
  // Fit's box: the full width it's given, its figure centred in it.
  fit: { alignSelf: 'stretch', alignItems: 'center' },
  figureRow: { flexDirection: 'row', alignItems: 'baseline' },
  unit: { ...type.numberS, color: color.ink },
  // The lit card at the watch's size: the phone's card, its padding and corners scaled down.
  amountCard: { padding: 14, paddingBottom: 16, borderRadius: radius.card },
  // Your times: 12 in; the glow gets the room the timeline's last row leaves under it.
  // 8 from the screen's sides, as watchOS's own list rows sit, wider than the page's 14: at 14,
  // "Arrived at gate" broke onto two lines beside its node.
  timesCard: { marginHorizontal: -6, padding: 12, paddingBottom: 4, borderRadius: radius.card },
  chip: { alignSelf: 'flex-start', height: 28, paddingHorizontal: 10, marginLeft: -10, marginTop: 2, borderRadius: 14, justifyContent: 'center', backgroundColor: color.slab2 },
  chipOn: { backgroundColor: color.ink },
  // The picker covers the screen, the watch's black, the title row the same height as the pages'.
  picker: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 20, backgroundColor: '#000000', paddingHorizontal: PAD + 2, paddingBottom: 14 },
  pickerHead: { height: TOP, paddingTop: ROW_TOP - 2, flexDirection: 'row', alignItems: 'center', gap: 8 },
  close: { width: 28, height: 28, borderRadius: 14, backgroundColor: color.slab2, alignItems: 'center', justifyContent: 'center' },
  pickerTitle: { flex: 1, color: color.ink },
  fields: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 4 },
  fieldCol: { alignItems: 'center' },
  // A field: 52 wide, AM/PM 48; ringed in lime while it's the one the Crown turns.
  field: { width: 52, height: 48, borderRadius: 12, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  fieldAp: { width: 48 },
  fieldOn: { borderColor: color.signal },
  step: { width: 28, height: 24, alignItems: 'center', justifyContent: 'center' },
  hide: { opacity: 0 },
  flip: { transform: [{ rotate: '180deg' }] },
  textBtn: { height: 36 },
  claim: { marginTop: 8, paddingVertical: 10, paddingHorizontal: 14, borderRadius: radius.option, borderCurve: 'continuous', backgroundColor: color.slab },
  claimLine: { flexDirection: 'row', gap: 6 },
});
