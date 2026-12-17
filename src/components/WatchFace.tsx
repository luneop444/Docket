import { useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import type { SFSymbol } from 'expo-symbols';
import { needsYou, stageWords } from '../logic/claims';
import { clock, clockBare, dur, money, rateShort } from '../logic/format';
import { placeOf, watchedStop } from '../logic/state';
import { dockTimeline, stopCalc, stopTime } from '../logic/stop';
import { useStore } from '../state/AppStore';
import { currentClaimId } from '../state/currentClaim';
import { useClaims } from '../state/useClaims';
import { color, fontFamily } from '../theme/tokens';
import { Sym } from './Icons';

/**
 * Docket on Apple Watch, beside the phone in the laptop frame: the same store, so a tap on either
 * shows on both, as the watch app and the iPhone app share one stop.
 *
 * Built to Apple's watchOS specs, not guessed:
 * - Screen: Series 11 46mm, 208 x 248 pt (416 x 496 px). Drawn at 1 pt to 1 px beside the 393 pt
 *   phone, which is about true to size (both near 6 pt a millimetre).
 * - Type: the 46mm default Dynamic Type size, xLarge: big figure 40 (Large Title), headline and
 *   body 17, footnote 15 (Caption 2) and 14 (Footnote 1). Nothing under 12, the watchOS minimum.
 * - Layout: a vertical page view the Digital Crown scrolls through, its page dots by the Crown;
 *   the app's title top left in the app's tint colour (Docket's lime) and the time top right,
 *   content aligned to the title's leading edge; black behind everything (OLED).
 * - Controls: at most one full-width capsule and one text button on a page (HIG: no more than
 *   two text buttons side by side, and a watch is for one quick action).
 * Docket's own type, colours and SF Symbols, as on the phone. Sending a claim stays on the
 * iPhone: it attaches the claim sheet and opens your text app, which a watch can't do well.
 */
const W = 208;
const H = 248;
const PAD = 12;
const TOP = 40;
const PAGES = ['Docket', 'Timeline', 'Claims'] as const;

export const WATCH = { width: W, height: H } as const;

export function WatchFace() {
  const [page, setPage] = useState(0);
  const scroll = useRef<ScrollViewInstance | null>(null);
  const go = (p: number) => scroll.current?.scrollTo({ y: p * H, animated: true });
  return (
    <View style={styles.case} accessibilityLabel="Docket on Apple Watch">
      <View style={styles.screen}>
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
          <Page>
            <TimelinePage />
          </Page>
          <Page>
            <ClaimsPage />
          </Page>
        </ScrollView>
        <ScreenGlow page={page} />
        <Header title={PAGES[page] ?? 'Docket'} />
        <Dots page={page} go={go} />
      </View>
      {/* The Digital Crown and the side button, as hardware: the Crown takes you back to the top. */}
      <Pressable accessibilityRole="button" accessibilityLabel="Digital Crown: back to the first page" onPress={() => go(0)} style={styles.crown} />
      <View style={styles.side} />
    </View>
  );
}

function Page({ children }: { children: ReactNode }) {
  return <View style={styles.page}>{children}</View>;
}

/** The app's title in its tint colour, top left; the time top right, as watchOS draws them. */
function Header({ title }: { title: string }) {
  const { s } = useStore();
  return (
    <View style={styles.header} pointerEvents="none">
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.time}>{clockBare(s.now)}</Text>
    </View>
  );
}

/** The page dots by the Crown, as watchOS shows a vertical page view. */
function Dots({ page, go }: { page: number; go: (p: number) => void }) {
  return (
    <View style={styles.dots}>
      {PAGES.map((p, i) => (
        <Pressable key={p} accessibilityRole="button" accessibilityLabel={p} onPress={() => go(i)} hitSlop={4}>
          <View style={[styles.dot, i === page && styles.dotOn]} />
        </Pressable>
      ))}
    </View>
  );
}

/* ---------- page 1: the stop ---------- */

function Now() {
  const { s, a } = useStore();
  const st = s.stop;
  const place = placeOf(s.load);

  if (st.phase === 'arriving') {
    return (
      <Col>
        <Small>{place.name}</Small>
        <Big17>Loading or unloading here?</Big17>
        <Small>{`Counts from ${clock(st.arrive ?? s.now)}`}</Small>
        <Fill />
        <WButton label="Yes, count it" onPress={() => { a.hideArrival(null); a.confirmArrival(); }} />
        <WButton label="Not a stop" text onPress={a.cancelArrival} />
      </Col>
    );
  }

  if (st.phase === 'dock') {
    const c = stopCalc(st, s.now, s.rules);
    const at = stopTime(st, s.now);
    const paid = s.now >= c.freeEnd;
    const waited = s.now - (st.arrive ?? s.now);
    const canCheckIn = dockTimeline(st, s.now, s.rules).some((e) => e.canCheckIn);
    return (
      <Col>
        <Small numberOfLines={1}>{place.name}</Small>
        <View accessible accessibilityRole="timer" accessibilityLabel={paid ? `${money(c.owed)} owed. Waited ${dur(waited)}.` : `Waited ${dur(waited)}. Detention starts ${at(c.freeEnd)}.`}>
          <Text style={styles.label}>{paid ? `Detention · ${rateShort(s.rules.rate)}` : 'Waited'}</Text>
          {paid ? <Text style={styles.figure}>{money(c.owed)}</Text> : <WaitFigure text={dur(waited)} />}
          <Text style={styles.label}>{paid ? `Waited ${dur(waited)}` : `Detention starts ${at(c.freeEnd)}`}</Text>
        </View>
        <Fill />
        {canCheckIn ? <WButton label="I checked in" onPress={a.checkIn} /> : st.live ? <WButton label="I left" onPress={() => a.leave()} /> : null}
      </Col>
    );
  }

  if (st.phase === 'left' || st.phase === 'logged') return <Finished />;

  // Between stops.
  const next = watchedStop(s.load);
  if (next) {
    return (
      <Col>
        <Small>Next stop</Small>
        <Big17>{next.name}</Big17>
        <Small>{`Appointment ${clock(next.at)}`}</Small>
        <Fill />
        <WButton label="I’m here" onPress={() => a.arriveNow()} />
      </Col>
    );
  }
  const watching = s.location === 'always' && s.rules.start !== 'appt';
  return (
    <Col>
      <Sym name={watching ? 'location.fill' : 'location'} c={watching ? color.signal : color.sub} size={20} />
      <View style={{ height: 8 }} />
      <Big17>{watching ? 'Watching for your next stop' : s.location == null ? 'Location is off' : 'No stop right now'}</Big17>
      <Small>{watching ? 'When you park, Docket asks if you’re loading.' : 'Set it up in Docket on your iPhone.'}</Small>
    </Col>
  );
}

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
        : 'Add your BOL on your iPhone'
      : claim?.stage === 'unsent'
        ? 'Send the claim from your iPhone'
        : claim
          ? stageWords(claim).note
          : null;
  return (
    <Col>
      <Small numberOfLines={1}>{placeOf(s.load).name}</Small>
      <Small numberOfLines={1}>{`${at(st.arrive ?? s.now)} – ${at(st.leave ?? s.now)}`}</Small>
      <Text style={styles.label}>{nothing ? 'Done inside free time' : 'Detention owed'}</Text>
      <Text style={[styles.figure, !nothing && styles.lime]}>{money(c.owed)}</Text>
      {next ? <Small>{next}</Small> : null}
      <Fill />
      {st.phase === 'left' && nothing ? <WButton label="Done" onPress={a.finishStop} /> : null}
    </Col>
  );
}

/** "1h 12m" as the phone sets it: the digits big, the units smaller, so the digits are what's read. */
function WaitFigure({ text }: { text: string }) {
  const parts = text.split(/(\d+)/).filter(Boolean);
  return (
    <Text style={styles.figure}>
      {parts.map((x, i) => (/\d/.test(x) ? x : <Text key={i} style={styles.unit}>{x.trim()}{i < parts.length - 1 ? ' ' : ''}</Text>))}
    </Text>
  );
}

/* ---------- page 2: the stop's timeline ---------- */

const ICON: Record<string, SFSymbol> = {
  pin: 'mappin',
  clock: 'clock',
  check: 'checkmark',
  hourglass: 'hourglass',
  dollar: 'dollarsign',
  doc: 'doc.text',
};
const WEIGHT: Record<string, 'semibold' | 'regular' | 'bold' | 'medium'> = {
  pin: 'semibold',
  clock: 'regular',
  check: 'bold',
  hourglass: 'bold',
  dollar: 'bold',
  doc: 'regular',
};

function TimelinePage() {
  const { s } = useStore();
  const st = s.stop;
  if (st.phase !== 'dock') {
    return (
      <Col>
        <Big17>No stop on the clock</Big17>
        <Small>Your stop’s times show here once you’re at the dock.</Small>
      </Col>
    );
  }
  const rows = dockTimeline(st, s.now, s.rules);
  return (
    <View style={styles.rows}>
      {rows.map((e, i) => {
        const on = e.state === 'current';
        const done = e.state === 'done';
        return (
          <View key={e.title} style={styles.tRow}>
            <View style={styles.rail}>
              <View style={[styles.node, done && styles.nodeDone, on && styles.nodeOn]}>
                <Sym name={ICON[e.icon]} w={WEIGHT[e.icon]} c={done || on ? color.onSignal : color.sub} size={9} />
              </View>
              {i < rows.length - 1 ? <View style={[styles.seg, e.segment === 'past' && styles.segPast]} /> : null}
            </View>
            <View style={styles.tText}>
              <Text style={[styles.tTitle, !done && !on && styles.dim]} numberOfLines={1}>{e.title}</Text>
              {!e.canCheckIn && e.time ? (
                <Text style={styles.tTime}>{e.time.replace(/ (AM|PM)$/, '')}</Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/* ---------- page 3: claims that need you ---------- */

function ClaimsPage() {
  const claims = useClaims();
  const mine = claims.filter(needsYou);
  const owed = claims.filter((c) => c.stage !== 'paid').reduce((t, c) => t + c.left, 0);
  return (
    <Col>
      <Text style={styles.label}>Owed to you</Text>
      <Text style={[styles.figure, styles.figureSm]}>{money(owed)}</Text>
      <View style={{ height: 8 }} />
      {mine.length ? (
        mine.slice(0, 2).map((c) => (
          <View key={c.id} style={styles.claim}>
            <Text style={styles.claimName} numberOfLines={1}>{c.load.name}</Text>
            <View style={styles.claimTop}>
              <Text style={styles.claimChip} numberOfLines={1}>{stageWords(c).chip}</Text>
              <Text style={styles.claimMoney}>{money(c.left)}</Text>
            </View>
          </View>
        ))
      ) : (
        <Small>Nothing needs you right now.</Small>
      )}
      {mine.length > 2 ? <Small>{`${mine.length - 2} more on your iPhone`}</Small> : null}
    </Col>
  );
}

/* ---------- pieces ---------- */

function Col({ children }: { children: ReactNode }) {
  return <View style={styles.col}>{children}</View>;
}
const Fill = () => <View style={{ flex: 1 }} />;

function Small({ children, numberOfLines }: { children: ReactNode; numberOfLines?: number }) {
  return (
    <Text style={styles.small} numberOfLines={numberOfLines}>
      {children}
    </Text>
  );
}
function Big17({ children }: { children: ReactNode }) {
  return <Text style={styles.body}>{children}</Text>;
}

/** A watch button: a full-width capsule (Docket's primary, white on black), or a text button. */
function WButton({ label, onPress, text }: { label: string; onPress: () => void; text?: boolean }) {
  const [down, setDown] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
      style={[text ? styles.textBtn : styles.btn, down && !text && styles.btnDown, down && text && { opacity: 0.5 }]}
    >
      <Text style={[styles.btnLabel, text && styles.textBtnLabel]}>{label}</Text>
    </Pressable>
  );
}

/**
 * Lime light along the screen's lower edge while detention runs, on the stop's page: the money is
 * running (the phone's edge light on its timeline card; HIG: a background colour can carry state).
 */
function ScreenGlow({ page }: { page: number }) {
  const { s } = useStore();
  const st = s.stop;
  const on = st.phase === 'dock' && s.now >= stopCalc(st, s.now, s.rules).freeEnd && page === 0;
  return on ? <View pointerEvents="none" style={styles.glow} /> : null;
}

const tab = { fontVariant: ['tabular-nums'] as const };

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
  /** Crown: a ridged cylinder on the right, a third of the way down; the side button under it. */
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
  screen: {
    width: W,
    height: H,
    borderRadius: 52,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  page: { width: W, height: H, paddingTop: TOP, paddingHorizontal: PAD, paddingBottom: 14 },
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
    backgroundColor: '#000000',
  },
  title: { fontFamily: fontFamily.semibold, fontSize: 17, color: color.signal },
  time: { fontFamily: fontFamily.semibold, fontSize: 17, color: '#FFFFFF', ...tab },
  dots: { position: 'absolute', right: 4, top: H / 2 - 22, gap: 5, alignItems: 'center' },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.3)' },
  dotOn: { height: 9, backgroundColor: '#FFFFFF' },
  col: { flex: 1, paddingHorizontal: 2 },
  small: { fontFamily: fontFamily.regular, fontSize: 15, lineHeight: 18, color: color.sub },
  body: { fontFamily: fontFamily.medium, fontSize: 17, lineHeight: 20, color: '#FFFFFF', marginVertical: 2 },
  label: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 17, color: color.sub, marginTop: 4 },
  figure: { fontFamily: fontFamily.medium, fontSize: 40, lineHeight: 44, letterSpacing: -1.6, color: '#FFFFFF', ...tab },
  unit: { fontSize: 24, letterSpacing: -0.6 },
  figureSm: { fontSize: 30, lineHeight: 34, letterSpacing: -1 },
  lime: { color: color.signal },
  btn: {
    height: 44,
    borderRadius: 22,
    borderCurve: 'continuous',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDown: { backgroundColor: color.signal },
  btnLabel: { fontFamily: fontFamily.semibold, fontSize: 17, color: '#111111' },
  textBtn: { height: 32, alignItems: 'center', justifyContent: 'center' },
  textBtnLabel: { color: color.sub, fontFamily: fontFamily.medium },
  glow: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    borderRadius: 52,
    borderCurve: 'continuous',
    boxShadow: 'inset 0 -34px 46px -30px rgba(212,245,76,0.7), inset 0 0 3px rgba(212,245,76,0.55)',
  },
  rows: { paddingHorizontal: 2 },
  tRow: { flexDirection: 'row', gap: 8, height: 34 },
  rail: { width: 18, alignItems: 'center' },
  node: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#2C2C2A', alignItems: 'center', justifyContent: 'center' },
  nodeDone: { backgroundColor: '#FFFFFF' },
  nodeOn: { backgroundColor: color.signal },
  seg: { flex: 1, width: 2, backgroundColor: '#2C2C2A', marginVertical: 1 },
  segPast: { backgroundColor: '#FFFFFF' },
  tText: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 4, paddingTop: 0 },
  tTitle: { flexShrink: 1, fontFamily: fontFamily.medium, fontSize: 15, lineHeight: 18, color: '#FFFFFF' },
  dim: { color: color.sub },
  tTime: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 18, color: color.sub, ...tab },
  tAction: { fontFamily: fontFamily.semibold, fontSize: 14, lineHeight: 18, color: color.signal },
  claim: { backgroundColor: '#2C2C2A', borderRadius: 16, borderCurve: 'continuous', paddingVertical: 8, paddingHorizontal: 12, marginBottom: 6 },
  claimTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  claimName: { fontFamily: fontFamily.medium, fontSize: 15, lineHeight: 18, color: '#FFFFFF' },
  claimMoney: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 17, color: '#FFFFFF', ...tab },
  claimChip: { flex: 1, fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 17, color: color.flag },
});
