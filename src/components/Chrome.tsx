/**
 * Screen chrome: safe areas, the Docket top bar, back bar, page header and the
 * scroll + footer scaffold every screen uses.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { router, useIsFocused, useNavigation, usePathname, useRoute } from 'expo-router';
import { createContext, isValidElement, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TODAY_LABEL } from '../logic/sampleData';
import { headerDate } from '../logic/history';
import { islandStage } from '../logic/stop';
import { useStore } from '../state/AppStore';
import { color, fontFamily, type } from '../theme/tokens';
import { BandScrollView } from './BandScrollView';
import { LiquidGroup, LiquidPill } from './LiquidGlass';
import { ChevronLeft, PersonIcon } from './Icons';
import { BAR_MS, useReduceMotion, useStepMotion } from './stepMotion';
import { Tappable } from './Tappable';
import { useTabTop } from './tabTop';
import { T } from './ui';
import { LogoMark } from './Logo';
import { titleOfRoute } from './titles';

/** True when the app is drawn inside the desktop phone frame. */
export const FrameContext = createContext(false);
export const useFramed = () => useContext(FrameContext);

export function useIslandStage() {
  const { s } = useStore();
  const path = usePathname();
  return islandStage(s.stop, s.now, s.rules, path === '/summary');
}

/** Space for the status bar (faked in the desktop frame, real safe area on a phone). */
export function useInsets() {
  const framed = useFramed();
  const insets = useSafeAreaInsets();
  // The frame is a 393 × 852 iPhone 15/16 with the Dynamic Island: content starts 59 down there,
  // under the island. 48 was the notch iPhones' inset and put every title 11pt high (1 Dec).
  if (framed) return { top: 59, footerBottom: 34, tabBottom: 22 };
  return {
    top: Math.max(12, insets.top),
    footerBottom: Math.max(20, insets.bottom),
    tabBottom: insets.bottom,
  };
}

/** How far below the status strip content fades out as it scrolls under it. */
const TOP_FADE = 24;

/** Height of the floating tab pill. */
export const TAB_PILL = 64;

/**
 * Where the floating tab pill sits (12 above the home indicator's area) and how
 * much bottom padding a tab screen needs so its last row can scroll clear of it.
 */
export function useTabSpace() {
  const { tabBottom } = useInsets();
  const pillBottom = Math.max(12, tabBottom - 12);
  return { pillBottom, space: pillBottom + TAB_PILL + 24 };
}

export function TopSafe() {
  return <View style={{ height: useInsets().top }} />;
}

export function Wordmark() {
  return (
    <View style={styles.wordmark}>
      <LogoMark height={22} />
      <Text style={styles.wordmarkText}>Docket</Text>
    </View>
  );
}

/** Docket wordmark on the left, optional actions on the right. */
export function TopBar({ trailing, title }: { trailing?: ReactNode; title?: string }) {
  return (
    <>
      <TopSafe />
      {/* The row is the title's place in the page (measured from the page's top). */}
      <PageTitle text={title ?? ''} style={styles.topbar}>
        {/* Same as every other tab's title (PageHead), so the title doesn't change size as you switch tabs. */}
        {title ? (
          <Text accessibilityRole="header" style={[type.bodyStrong, styles.pageTitle]}>
            {title}
          </Text>
        ) : (
          <Wordmark />
        )}
        <View style={styles.trailing}>{trailing}</View>
      </PageTitle>
    </>
  );
}

/** Date + profile button (opens Your rules). `noDate` when the date is already the title. */
export function ProfileTrailing({ noDate }: { noDate?: boolean } = {}) {
  const { s } = useStore();
  return (
    <>
      {noDate ? null : <T v="bodyTiny">{headerDate(s.stop, TODAY_LABEL)}</T>}
      <Tappable accessibilityRole="button" accessibilityLabel="Profile and rules" highlight="fade" onPress={() => router.push('/rules')} style={styles.iconBtn}>
        <PersonIcon />
      </Tappable>
    </>
  );
}

/** The onboarding header row: back and step pills, centred in 52. */
export const BAR_H = 52;
/**
 * How far titles sit below the bar row's natural spot. Pushed pages (a back button above the
 * title): the title sat 9pt higher than Apple's. In the
 * iOS 26 kit ("Toolbar - Top - iPhone", Style=Large Title) the title's text box is 54–95 under
 * the status bar, centre 74.5; ours was 52–79, centre 65.5 (measured 1 Dec). Tab titles (Today,
 * Claims, Companies) drop by the same 9 so every page's title moves alike (Edward, 1 Dec).
 */
const TITLE_DROP = 9;
/** Room under a screen's content, above its footer. */
const PAD_BOTTOM = 28;
/**
 * How far above the footer content fades out, as TOP_FADE does under the status bar. The same as
 * the room under the content, so scrolled to the end nothing is left faded.
 */
const FOOT_FADE = PAD_BOTTOM;
/** Content starts 10 under the header row; the 44 pills end (52 − 44) / 2 above its bottom. */
const UNDER_AT = 10 + (BAR_H - 44) / 2 + TITLE_DROP;
/** Whether content has scrolled under the onboarding header (its pills turn to glass). */
const HeaderUnder = createContext(false);

/**
 * Back, on detail screens. It stays reachable from anywhere on the page, so it floats and
 * the page scrolls under it: bare at rest, in a glass pill (the nav bar's glass) once
 * something is under it. Same as the onboarding back button.
 */
/**
 * The name of the screen Back returns to: the one under this one in the stack, as iOS labels its
 * back button. A fixed label lied whenever a screen could be reached two ways: a claim opened from
 * Today said "Claims" and went back to Today (Edward, 5 Dec). `fallback` is for a screen opened
 * straight from a link, with nothing under it.
 */
export function useBackLabel(fallback: string) {
  const nav = useNavigation();
  const st = nav.getState();
  if (!st || st.index < 1) return fallback;
  const under = st.routes[st.index - 1] as Parameters<typeof titleOfRoute>[0];
  const t = titleOfRoute(under);
  // iOS shortens a long one to "Back" so the pill never crowds the page.
  return t ? (t.length > 14 ? 'Back' : t) : fallback;
}

/**
 * `label`: only where Back goes somewhere fixed (not to the screen underneath); then it names
 * that place. Otherwise leave it out and give `fallback`, where Back goes when nothing is under it.
 */
export function BackBar({ onPress, label: fixed, fallback = 'Back' }: { onPress: () => void; label?: string; fallback?: string }) {
  const backTo = useBackLabel(fallback);
  const label = fixed ?? backTo;
  const { top } = useInsets();
  const under = useContext(HeaderUnder);
  // The pill hugs the label: measured once it's laid out (a fair guess until then).
  const [w, setW] = useState(Math.round(40 + label.length * 9.5));
  return (
    <View style={{ height: top + BAR_H }} pointerEvents="box-none">
      <View style={{ height: top }} pointerEvents="none" />
      <View style={styles.glassRow} pointerEvents="box-none">
        <LiquidGroup>
          <LiquidPill w={w} h={44} on={under}>
            <Tappable
              accessibilityRole="button"
              // No container at rest, so no lime: the label dims on press (Tappable 'fade').
              highlight="fade"
              onPress={onPress}
              onLayout={(e) => setW(Math.ceil(e.nativeEvent.layout.width))}
              style={styles.back}
            >
              <ChevronLeft />
              <Text style={styles.backText}>{label}</Text>
            </Tappable>
          </LiquidPill>
        </LiquidGroup>
      </View>
    </View>
  );
}

export const ONBOARDING_STEPS = 3;

/** v2 header: chevron back on the left, onboarding step dashes on the right (if a step is given). */
/**
 * Onboarding header: back and the step dashes. It floats and the screen scrolls under it;
 * only while something is under it do they sit in glass (a circle and a capsule, the nav
 * bar's liquid glass, LiquidGlass.web.tsx). At rest over the empty top they're bare.
 */
export function OnboardingBar({ step, onBack }: { step?: number; onBack: () => void }) {
  // Between two pages that both have this bar, it stays put and only the page slides (Edward,
  // 6 Dec: the slide is fine, the top shouldn't slide). For that, one copy is drawn above the
  // stack (OnboardingHead) and the pages' own copies hide. Coming from or going to a page
  // without the bar, each page's own copy shows and slides with it.
  const under = useContext(HeaderUnder);
  // This page's own path, from its route: the global pathname still names the old page while a
  // pushed page first renders.
  const path = `/${useRoute().name}`;
  const back = useRef(onBack);
  useEffect(() => {
    back.current = onBack;
  }, [onBack]);
  useEffect(() => {
    fileHead(path, { step, under, onBack: () => back.current() });
  }, [path, step, under]);
  useEffect(() => () => fileHead(path, null), [path]);
  const fixed = useHeads().fixed;
  return <HeadRow h={{ step, under, onBack }} hidden={fixed} />;
}

type Head = { step?: number; under: boolean; onBack: () => void };
/** What each mounted page's bar shows, by path; and whether the copy above the stack is up. */
const heads = new Map<string, Head>();
let headsState = { version: 0, fixed: false };
const headSubs = new Set<() => void>();
function bumpHeads(fixed = headsState.fixed) {
  headsState = { version: headsState.version + 1, fixed };
  headSubs.forEach((f) => f());
}
function fileHead(path: string, h: Head | null) {
  if (h) heads.set(path, h);
  else heads.delete(path);
  bumpHeads();
}
const subscribeHeads = (cb: () => void) => {
  headSubs.add(cb);
  return () => {
    headSubs.delete(cb);
  };
};
const useHeads = () => useSyncExternalStore(subscribeHeads, () => headsState, () => headsState);

/**
 * The pages that have an OnboardingBar, with their step. Listed so a move between two of them,
 * and the step it lands on, is known the moment the path changes, before the new page renders.
 */
const BAR_STEPS: Record<string, number | undefined> = {
  '/sign-in': undefined,
  '/verify': undefined,
  '/account': 1,
  '/company': 2,
  '/edit-rules': 3,
  '/add-load': undefined,
  '/check-stops': undefined,
};
const hasBar = (path: string) => path in BAR_STEPS;

/** The one copy of the bar above the stack, for moves between two pages that have it. */
export function OnboardingHead() {
  const path = usePathname();
  useHeads();
  const [moved, setMoved] = useState({ path, from: null as string | null });
  if (moved.path !== path) setMoved({ path, from: moved.path });
  const from = moved.from;
  const fixed = hasBar(path) && from != null && hasBar(from);
  // Tell the pages' copies to hide or show before this paints, so neither blinks.
  useLayoutEffect(() => {
    if (headsState.fixed !== fixed) bumpHeads(fixed);
  }, [fixed]);
  if (!fixed) return null;
  // A pushed page files its bar a beat after the path changes; until then show the page it
  // came from (still mounted, sliding out), with the new step so the dashes move as it slides.
  const old = from ? heads.get(from) : undefined;
  const h = heads.get(path) ?? (old && { ...old, step: BAR_STEPS[path] });
  if (!h) return null;
  return (
    <View style={styles.headLayer} pointerEvents="box-none">
      <HeadRow h={h} />
    </View>
  );
}

function HeadRow({ h, hidden }: { h: Head; hidden?: boolean }) {
  const { top } = useInsets();
  return (
    <View
      style={[{ height: top + BAR_H }, hidden && styles.hiddenRow]}
      pointerEvents={hidden ? 'none' : 'box-none'}
      aria-hidden={hidden || undefined}
    >
      <View style={{ height: top }} pointerEvents="none" />
      <View style={styles.glassRow} pointerEvents="box-none">
        <LiquidGroup>
          <LiquidPill w={44} h={44} on={h.under}>
            <Tappable
              accessibilityRole="button"
              accessibilityLabel="Back"
              highlight="fade"
              onPress={h.onBack}
              style={styles.iconBtn}
              {...(hidden ? { accessible: false, focusable: false } : null)}
            >
              <ChevronLeft />
            </Tappable>
          </LiquidPill>
        </LiquidGroup>
        {h.step ? (
          <View style={styles.centerAbs} pointerEvents="box-none">
            <LiquidGroup>
              <LiquidPill w={DASHES_W + 32} h={44} on={h.under}>
                <StepDashes step={h.step} inline />
              </LiquidPill>
            </LiquidGroup>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** Centered dashes; only the current step is long and dark (reference: Pinterest pin 737183032797648903). */
// Figma Onboarding v3 (E1 Progress): 40 for this step, 27 for the rest, 4 apart, #D7DBE0.
const DASH = 27;
const DASH_ON = 40;
/** The four dashes end to end: one long, three short, 4 apart. */
const DASHES_W = DASH_ON + DASH * (ONBOARDING_STEPS - 1) + 4 * (ONBOARDING_STEPS - 1);

function StepDashes({ step, inline }: { step: number; inline?: boolean }) {
  // Drawn once above the stack now (OnboardingHead), so it sees the step change itself: the dash
  // it was on shrinks as the new one grows. useStepMotion still records the step for the pages.
  useStepMotion(step);
  const reduce = useReduceMotion();
  const [seen, setSeen] = useState({ step, from: null as number | null });
  if (seen.step !== step) setSeen({ step, from: seen.step });
  const from = seen.from;
  const animate = from != null && from !== step;
  const [t] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!animate) return;
    t.setValue(0);
    if (reduce) {
      t.setValue(1);
      return;
    }
    const run = Animated.timing(t, {
      toValue: 1,
      duration: BAR_MS,
      easing: Easing.inOut(Easing.ease),
      useNativeDriver: false,
    });
    run.start();
    return () => run.stop();
  }, [animate, reduce, t, step]);

  return (
    <View
      pointerEvents="none"
      style={inline ? styles.dashInline : styles.dashRow}
      accessibilityRole="progressbar"
      accessibilityLabel={`Step ${step} of ${ONBOARDING_STEPS}`}
    >
      {Array.from({ length: ONBOARDING_STEPS }, (_, i) => {
        const n = i + 1;
        const growing = n === step;
        const shrinking = animate && n === from;
        if (!growing && !shrinking)
          return <View key={n} style={[styles.dash, { width: DASH, backgroundColor: color.track }]} />;
        const range = growing ? [DASH, DASH_ON] : [DASH_ON, DASH];
        const tint = growing ? [color.track, color.ink] : [color.ink, color.track];
        return (
          <Animated.View
            key={n}
            style={[
              styles.dash,
              {
                width: t.interpolate({
                  inputRange: [0, 1],
                  outputRange: range,
                }),
                backgroundColor: t.interpolate({
                  inputRange: [0, 1],
                  outputRange: tint,
                }),
              },
            ]}
          />
        );
      })}
    </View>
  );
}

/** Title row for Paycheck and Companies. */
export function PageHead({ title, right }: { title: string; right?: string }) {
  return (
    <>
      <TopSafe />
      <PageTitle text={title} style={styles.pagehead}>
        {/* The screen's name is its heading, so a screen reader can find it (WCAG 2.4.6, 1.3.1). */}
        <Text accessibilityRole="header" style={[type.bodyStrong, styles.pageTitle]}>
          {title}
        </Text>
        {right ? <T v="bodyTiny">{right}</T> : null}
      </PageTitle>
    </>
  );
}

/**
 * Slides onboarding content in under a still header: from the right going
 * forward, from the left going back. The previous screen is already gone
 * (the stack doesn't animate), so only the incoming half of the push shows.
 */
// Onboarding steps used to slide their own content in here (PushIn). They push as pages now, so
// this is a plain frame.
function Push({ children }: { step?: number; children: ReactNode }) {
  return <View style={styles.flex}>{children}</View>;
}

/**
 * Where the page's title sits in its content, so the Screen can keep the title in view once it
 * scrolls under the top (Edward, 6 Dec, iOS Settings: the large title scrolls away and the same
 * name stays, small and centred, at the top).
 */
const TitleCtx = createContext<((text: string, y: number, h: number) => void) | null>(null);

/**
 * The page's title: wrap the heading in it, as the first thing in the page's content, with the
 * name to keep at the top once it has scrolled away.
 */
export function PageTitle({ text, children, style }: { text: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const report = useContext(TitleCtx);
  return (
    <View style={style} onLayout={text ? (e) => report?.(text, e.nativeEvent.layout.y, e.nativeEvent.layout.height) : undefined}>
      {children}
    </View>
  );
}

/** Header + scrolling content + optional pinned footer. */
export function Screen({
  header,
  footer,
  children,
  contentStyle,
  scrollRef,
  onScrollY,
  overlay,
  step,
  tabs,
}: {
  header: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  /** For screens that jump to a spot in their content (the A–Z company index). */
  scrollRef?: RefObject<ScrollViewInstance | null>;
  onScrollY?: (y: number) => void;
  /** Pinned over the scrolling area, e.g. an index strip. */
  overlay?: ReactNode;
  /** Onboarding step: the content (not the header) pushes in from the side. */
  step?: number;
  /** A tab screen: leave room under the content for the floating tab pill. */
  tabs?: boolean;
}) {
  const { footerBottom } = useInsets();
  const { space } = useTabSpace();
  // A tab screen scrolls back to the top when its tab is tapped again (tabTop.ts).
  const ownScroll = useRef<ScrollViewInstance>(null);
  const scroller = scrollRef ?? ownScroll;
  const path = usePathname();
  useTabTop(tabs ? path : null, scroller);
  const focused = useIsFocused();
  const { top } = useInsets();
  // Headers with a control (back) float over the content, which scrolls under their glass.
  // Title headers (a tab's title and date) are labels the tab bar already says: they scroll
  // away with the page (Apple's large titles do too).
  const over = isValidElement(header) && (header.type === OnboardingBar || header.type === BackBar);
  const inline = !over;
  // Scroll only when the content needs it: the room left under it (PAD_BOTTOM, or the tab
  // pill's space) is not a reason to scroll when everything above it already fits.
  // On a tab screen that room is where the tab pill floats, over the content: anything that
  // reaches into it is hidden behind the pill, so it has to be able to scroll up past it.
  const padBottom = tabs ? 0 : PAD_BOTTOM;
  const [viewH, setViewH] = useState(0);
  const [contentH, setContentH] = useState(0);
  const needsScroll = !viewH || !contentH || contentH - padBottom > viewH + 0.5;
  // Something is under the floating header once the first item scrolls up past its pills.
  const [under, setUnder] = useState(false);
  // The page's title, small and centred at the top, once its own starts to go: under the back
  // button's row on a pushed page (from then on the row hides what passes under it, as iOS's bar
  // does), or a third of the way off the top on a tab, whose title sits in that row itself.
  const [title, setTitle] = useState<{ text: string; y: number; h: number } | null>(null);
  const [scrolledTitle, setScrolledTitle] = useState(false);
  const report = useCallback((text: string, y: number, h: number) => {
    setTitle((t) => (t && t.text === text && t.y === y && t.h === h ? t : { text, y, h }));
  }, []);
  const titleY = useRef(0);
  const [titleIn] = useState(() => new Animated.Value(0));
  const reduce = useReduceMotion();
  const showTitle = !!title && needsScroll && scrolledTitle;
  useEffect(() => {
    Animated.timing(titleIn, { toValue: showTitle ? 1 : 0, duration: reduce ? 0 : 160, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [showTitle, reduce, titleIn]);
  const onScroll = (y: number) => {
    titleY.current = y;
    if (title) setScrolledTitle(over ? y > title.y - (top + BAR_H) + 2 : y > title.y + title.h / 3 - top);
    if (over) setUnder(y > UNDER_AT);
    onScrollY?.(y);
  };
  return (
    <View style={styles.screen}>
      {/* First in reading and Tab order, as it's first on screen (WCAG 2.4.3: Back came after the
          page's buttons); zIndex keeps it drawn over the page and the top fade. */}
      {over ? (
        <HeaderUnder.Provider value={under && needsScroll}>
          <View style={[styles.headOver, styles.headFront]} pointerEvents="box-none">{header}</View>
        </HeaderUnder.Provider>
      ) : null}
      <Push step={step}>
        <BandScrollView
          scrollRef={scroller}
          // Marks the screen that's showing, so glass over it pictures this page (glassLook.ts).
          {...({ dataSet: { glassScreen: focused ? 'on' : 'off' } } as object)}
          style={styles.flex}
          contentContainerStyle={[styles.scroll, step ? styles.stepTop : null, over ? { paddingTop: top + TITLE_DROP + (step ? BAR_H + 10 : BAR_H) } : null, tabs ? { paddingBottom: space } : null, contentStyle]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          // Dragging the page puts the keyboard away, as in Contacts and Settings.
          keyboardDismissMode="on-drag"
          scrollEnabled={needsScroll}
          onLayout={(e) => setViewH(e.nativeEvent.layout.height)}
          onContentSizeChange={(_, h) => setContentH(h)}
          onScroll={(e) => onScroll(e.nativeEvent.contentOffset.y)}
          scrollEventThrottle={16}
        >
          <TitleCtx.Provider value={report}>
            {inline ? <View style={styles.inlineHead}>{header}</View> : null}
            {children}
          </TitleCtx.Provider>
        </BandScrollView>
        {overlay}
        {footer ? (
          <View style={[styles.footer, { paddingBottom: footerBottom }]}>
            {/* Content scrolling down to the footer fades out above it, as it does under the status
                bar, instead of being cut off by a hard edge mid-card (Edward, 5 Dec). Only when
                the page scrolls: with everything on screen there's nothing to fade. */}
            {needsScroll ? (
              <LinearGradient
                pointerEvents="none"
                colors={[`${color.canvas}00`, color.canvas]}
                style={styles.footFade}
              />
            ) : null}
            {footer}
          </View>
        ) : null}
      </Push>
      {/* Content passing under the status bar fades out instead of running into it: hidden through
          the whole status strip (time, island, battery), then a soft fade below it. The solid part
          used to end at 0.6 of top + 14, above the island's bottom, so content showed beside the
          clock (23 Nov). */}
      <LinearGradient
        pointerEvents="none"
        colors={[color.canvas, color.canvas, `${color.canvas}00`]}
        locations={[0, top / (top + TOP_FADE), 1]}
        style={[styles.topFade, { height: top + TOP_FADE }]}
      />
      {/* With the title kept at the top, the fade reaches down past its row too, so what scrolls
          under the title doesn't run through its letters. */}
      {title ? (
        <Animated.View pointerEvents="none" style={[styles.topFade, { height: top + BAR_H + TOP_FADE, opacity: titleIn }]}>
          <LinearGradient
            colors={[color.canvas, color.canvas, `${color.canvas}00`]}
            locations={[0, (top + BAR_H * 0.7) / (top + BAR_H + TOP_FADE), 1]}
            style={styles.flex}
          />
        </Animated.View>
      ) : null}
      {title ? (
        <Animated.View pointerEvents="none" aria-hidden style={[styles.keptTitle, { top, height: BAR_H, opacity: titleIn }]}>
          <Text numberOfLines={1} style={[type.bodyStrong, { color: color.ink }]}>
            {title.text}
          </Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  headFront: { zIndex: 30 },
  // Centred on the screen, clear of the back pill on the left (as wide as on the right).
  keptTitle: { position: 'absolute', left: 0, right: 0, zIndex: 29, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 104 },
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: color.canvas, overflow: 'hidden' },
  scroll: { paddingHorizontal: 20, paddingBottom: PAD_BOTTOM },
  // Onboarding: 16 from the dashes to the title (6 from the bar's own padding + 10).
  stepTop: { paddingTop: 10 },
  footFade: { position: 'absolute', left: 0, right: 0, top: -FOOT_FADE, height: FOOT_FADE },
  footer: {
    paddingTop: 24,
    paddingHorizontal: 20,
    gap: 12,
    backgroundColor: color.canvas,
  },
  // Centered on the whole bar, not on the space beside the back button.
  dashRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 6,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
  },
  dash: { height: 3, borderRadius: 2, borderCurve: 'continuous' },
  dashInline: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  headOver: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 5 },
  // A title header inside the scroll: it brings its own 20 side padding.
  inlineHead: { marginHorizontal: -20 },
  topFade: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 4 },
  headLayer: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 40 },
  hiddenRow: { opacity: 0 },
  glassRow: { height: BAR_H, flexDirection: 'row', alignItems: 'center', paddingLeft: 14 },
  centerAbs: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  topbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 20,
    paddingRight: 8,
    paddingTop: TITLE_DROP,
    paddingBottom: 6,
    minHeight: 52 + TITLE_DROP,
  },
  backbar: { paddingLeft: 6 },
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wordmarkText: {
    fontFamily: fontFamily.semibold,
    fontSize: 19,
    letterSpacing: -0.1,
    color: color.ink,
  },
  trailing: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22, borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 44,
    paddingLeft: 6,
    paddingRight: 12,
    borderRadius: 22, borderCurve: 'continuous',
  },
  backText: { fontFamily: fontFamily.medium, fontSize: 17, color: color.ink },
  // Same row as the Today top bar, so the title sits where the wordmark does on every tab.
  pagehead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: TITLE_DROP,
    paddingBottom: 6,
    minHeight: 52 + TITLE_DROP,
  },
  pageTitle: { fontSize: 19, color: color.ink },
});
