import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { isOpen, needsYou, stageWords, type Claim } from '../logic/claims';
import { clock, clockBare, dur, money, rateShort } from '../logic/format';
import { placeOf, watchedStop } from '../logic/state';
import { dockTimeline, stopCalc, stopTime } from '../logic/stop';
import { useStore } from '../state/AppStore';
import { currentClaimId } from '../state/currentClaim';
import { useClaims } from '../state/useClaims';
import { useNow } from '../state/useNow';
import { color, radius, type } from '../theme/tokens';
import { LinearGradient } from 'expo-linear-gradient';
import { RollText } from './RollText';
import { GlowCard } from './Slab';
import { TimelineEventRow } from './Timeline';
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
const PAGES = 3;

export const WATCH = { width: W, height: H } as const;

export function WatchFace() {
  const { s } = useStore();
  const [page, setPage] = useState(0);
  const scroll = useRef<ScrollViewInstance | null>(null);
  const go = (p: number) => scroll.current?.scrollTo({ y: p * H, animated: true });
  const screen = useRef<ComponentRef<typeof View>>(null);
  useCrownWheel(screen);
  const atStop = s.stop.phase !== 'idle';
  // The title says what the page is: the stop's place (short, so it fits by the time), Your times
  // (the phone card's own head), Claims (the phone tab's).
  const titles = [atStop ? placeOf(s.load).short : 'Today', 'Your times', 'Claims'];
  return (
    <View style={styles.case} accessibilityLabel="Docket on Apple Watch">
      <View ref={screen} style={styles.screen}>
        <ScrollView
          ref={scroll}
          pagingEnabled
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={(e) => setPage(Math.round(e.nativeEvent.contentOffset.y / H))}
          style={{ width: W, height: H }}
        >
          <Page>
            <Now />
          </Page>
          <Page tall>
            <TimesPage />
          </Page>
          <Page tall>
            <ClaimsPage />
          </Page>
        </ScrollView>
        <Header title={titles[page] ?? titles[0]} />
        <Dots page={page} n={titles.length} go={go} />
      </View>
      {/* The Digital Crown and the side button: pressing the Crown goes back to the first page. */}
      <Pressable accessibilityRole="button" accessibilityLabel="Digital Crown: back to the first page" onPress={() => go(0)} style={styles.crown} />
      <View style={styles.side} />
    </View>
  );
}

/**
 * A mouse wheel or trackpad over the watch turns it like the Digital Crown. The pages snap, and
 * one wheel notch (about 100 px) is under half a page, so on its own it snapped straight back and
 * the watch never moved. Now a page taller than the screen scrolls first; at its end (or on a
 * one-screen page), one turn moves one page, as a Crown turn does. One page per gesture: a
 * trackpad's coast doesn't skip pages. Web only: on a device it's the finger and the Crown.
 */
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
      // The pager is the first scroll area; then the tall pages' own scrolls (Your times, Claims),
      // so page n's is scrollers[n]. The first page doesn't scroll.
      const scrollers = [...el.querySelectorAll('div')].filter((d) => ['auto', 'scroll'].includes(getComputedStyle(d).overflowY));
      const pager = scrollers[0];
      if (!pager) return;
      const at = Math.round(pager.scrollTop / H);
      const inner = at > 0 ? scrollers[at] : undefined;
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
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [screen]);
}

/** A page: the screen's height. `tall`: its own scroll, for content longer than the screen. */
function Page({ children, tall }: { children: ReactNode; tall?: boolean }) {
  if (!tall) return <View style={[styles.page, styles.pagePad]}>{children}</View>;
  return (
    <View style={styles.page}>
      <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false} contentContainerStyle={styles.pagePadTall}>
        {children}
      </ScrollView>
    </View>
  );
}

function Header({ title }: { title: string }) {
  const { s } = useStore();
  return (
    <View style={styles.header} pointerEvents="none">
      {/* Content scrolling up fades out under the title, as watchOS fades it under its bar. */}
      <LinearGradient colors={['#000000', 'rgba(0,0,0,0)']} style={styles.headerFade} />
      <Text style={[type.bodyStrong, styles.title]} numberOfLines={1}>
        {title}
      </Text>
      <Text style={[type.bodyStrong, styles.tabular, { color: color.ink }]}>{clockBare(s.now)}</Text>
    </View>
  );
}

/** The page dots by the Crown, as watchOS shows a vertical page view. */
function Dots({ page, n, go }: { page: number; n: number; go: (p: number) => void }) {
  return (
    <View style={styles.dots}>
      {Array.from({ length: n }, (_, i) => (
        <Pressable key={i} accessibilityRole="button" accessibilityLabel={`Page ${i + 1}`} onPress={() => go(i)} hitSlop={4}>
          <View style={[styles.dot, i === page && styles.dotOn]} />
        </Pressable>
      ))}
    </View>
  );
}

/* ---------- page 1: the stop, as Today ---------- */

function Now() {
  const { s, a } = useStore();
  const st = s.stop;

  if (st.phase === 'arriving') {
    // The phone's arrival sheet, in its words, with its two answers.
    return (
      <View style={styles.fill}>
        <T v="bodyStrong">Loading or unloading here?</T>
        <Gap h={4} />
        <T v="bodySmall">{`Parked 30 min. Your wait counts from ${clock(st.arrive ?? s.now)}.`}</T>
        <View style={styles.fill} />
        <Button label="Yes, count it" small onPress={() => { a.hideArrival(null); a.confirmArrival(); }} />
        <Button label="Not a stop" variant="text" small style={styles.textBtn} onPress={a.cancelArrival} />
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
          {s.location === 'always' ? '. Docket starts the clock when you pull in.' : ''}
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
  const appt = s.location === 'always';
  return (
    <View style={styles.fill}>
      <T v="bodyStrong">{watching ? 'Watching for your next stop' : off ? 'Location is off' : 'No stop right now'}</T>
      <Gap h={6} />
      <T v="bodySmall">
        {watching
          ? 'When you park, Docket asks if you’re loading.'
          : off
            ? 'Turn it on in Docket on your iPhone and it times your stops by itself.'
            : appt
              ? 'Your clock starts at the appointment, so add the load on your iPhone.'
              : 'Add today’s load on your iPhone, then tap I’m here when you pull in.'}
      </T>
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
    <View style={styles.fill}>
      {paid ? (
        <GlowCard style={styles.amountCard}>
          <View
            accessible
            accessibilityRole="timer"
            accessibilityLabel={`Detention since ${at(c.freeEnd)} at ${rateShort(s.rules.rate)}: ${money(c.owed)} so far. Waited ${dur(waited)}.`}
            style={styles.centre}
          >
            <T v="bodySmall">{`Since ${at(c.freeEnd)} · ${rateShort(s.rules.rate)}`}</T>
            <Money v={c.owed} />
            <T v="bodySmall">{`Waited ${dur(waited)}`}</T>
          </View>
        </GlowCard>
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
      <View style={styles.fill} />
      {canCheckIn ? <Button label="I checked in" small onPress={a.checkIn} /> : st.live ? <Button label="I left" small onPress={() => a.leave()} /> : null}
    </View>
  );
}

/** "1h 12m" as Today sets it: the digits roll, the units smaller on their baseline. */
function WaitFigure({ min }: { min: number }) {
  const m = Math.max(0, Math.floor(min));
  const h = Math.floor(m / 60);
  const mm = h ? String(m % 60).padStart(2, '0') : String(m);
  const digits = [type.numberL, styles.tabular, { color: color.ink }];
  return (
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
  );
}

/**
 * Money in the lit card, rolling as on the phone, at Number/L, or Number/M from $1,000 up: the
 * card's inside is 156 wide, and "$1,234.56" at 48 is wider. `small`: Number/M always.
 */
function Money({ v, small }: { v: number; small?: boolean }) {
  const text = money(v);
  const big = !small && text.length <= 7;
  return <RollText text={text} style={[big ? type.numberL : type.numberM, styles.tabular, styles.ink]} />;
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
          <T v="bodySmall">{nothing ? 'Done inside free time' : 'Detention owed'}</T>
          <Money v={c.owed} />
          <T v="bodySmall">{`${at(st.arrive ?? s.now)} – ${at(st.leave ?? s.now)}`}</T>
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

/* ---------- page 2: Your times, the phone's liquid timeline ---------- */

/**
 * The phone's own timeline rows: the liquid rail, the lit step, the flow and pour when a step is
 * done, and the "I checked in" pill in its row. The time goes under the title, where the phone
 * puts the detail: beside it, "Free time ends 2:12 PM" is wider than the watch.
 */
function TimesPage() {
  const { s, a } = useStore();
  const st = s.stop;
  if (st.phase !== 'dock') {
    return (
      <View>
        <T v="bodyStrong">No stop on the clock</T>
        <Gap h={6} />
        <T v="bodySmall">Your stop’s times show here once you’re at the dock.</T>
      </View>
    );
  }
  const events = dockTimeline(st, s.now, s.rules);
  return (
    <View>
      {events.map(({ canCheckIn, time, ...e }, i) => (
        <TimelineEventRow
          key={e.title}
          {...e}
          detail={time}
          action={canCheckIn ? { label: 'I checked in', onPress: a.checkIn } : undefined}
          above={i > 0 && events[i - 1].segment === 'past'}
        />
      ))}
    </View>
  );
}

/* ---------- page 3: Claims ---------- */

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
        <Gap h={6} />
        <T v="bodySmall">Every stop past free time lands here as a claim.</T>
      </View>
    );
  }
  return (
    <View>
      <GlowCard style={styles.amountCard}>
        <View style={styles.centre}>
          <T v="bodySmall">Still owed to you</T>
          <Money v={owed} small />
          {basis ? <T v="bodySmall" style={styles.centreText}>{basis}</T> : null}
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
    <View style={styles.claim} accessible accessibilityLabel={`${c.load.name}, ${w.chip}, ${money(c.left)}`}>
      {/* Two lines, as watchOS lists wrap: one cut "Keystone Cold St…" (the watch film, Dec 17). */}
      <T v="bodyStrong" numberOfLines={2}>
        {c.load.name}
      </T>
      <View style={styles.claimLine}>
        <T v="bodySmall" c={w.tone === 'flag' ? color.flag : color.sub} numberOfLines={1} style={styles.fill}>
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
  case: {
    width: W + 24,
    height: H + 24,
    padding: 12,
    borderRadius: 64,
    borderCurve: 'continuous',
    backgroundColor: '#1A1A1A',
    boxShadow: '0 0 0 1px #3A3A3A, inset 0 1px 0 rgba(255,255,255,0.12), 0 24px 60px rgba(0,0,0,0.28)',
  },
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
  pagePad: { paddingTop: TOP + 4, paddingHorizontal: PAD + 2, paddingBottom: 14 },
  pagePadTall: { paddingTop: TOP + 4, paddingHorizontal: PAD + 2, paddingBottom: 40 },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: TOP,
    paddingTop: 12,
    paddingHorizontal: PAD + 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#000000',
  },
  title: { flexShrink: 1, color: color.ink },
  headerFade: { position: 'absolute', left: 0, right: 0, top: TOP, height: 14 },
  dots: { position: 'absolute', right: 4, top: H / 2 - 22, gap: 5, alignItems: 'center' },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: color.track },
  dotOn: { height: 9, backgroundColor: color.ink },
  fill: { flex: 1 },
  centre: { alignItems: 'center' },
  centreText: { textAlign: 'center' },
  ink: { color: color.ink },
  freeFigure: { paddingTop: 4 },
  tabular: { fontVariant: ['tabular-nums'] },
  figureRow: { flexDirection: 'row', alignItems: 'baseline' },
  unit: { ...type.numberS, color: color.ink },
  // The lit card at the watch's size: the phone's card, its padding and corners scaled down.
  amountCard: { padding: 14, paddingBottom: 16, borderRadius: radius.card },
  textBtn: { height: 36 },
  claim: { marginTop: 8, paddingVertical: 10, paddingHorizontal: 14, borderRadius: radius.option, borderCurve: 'continuous', backgroundColor: color.slab },
  claimLine: { flexDirection: 'row', gap: 6 },
});
