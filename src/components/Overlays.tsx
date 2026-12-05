/**
 * Things drawn on top of the current screen: bottom sheets, the toast, and the
 * simulated Dynamic Island + lock screen Live Activity (Figma node 144:223).
 */
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { router, usePathname } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { clock, clockBare, dur, durShort, rateShort } from '../logic/format';
import { TODAY_LABEL } from '../logic/sampleData';
import { headerDate } from '../logic/history';
import { placeOf } from '../logic/state';
import { islandCopy, type IslandCopy, type Seg, type StepState } from '../logic/island';
import { applyFix, apptOf, orderDraft, stopCalc, stopTime, type FixDraft, type Stop } from '../logic/stop';
import { tick } from '../logic/haptics';
import { useStore, type MessageStep } from '../state/AppStore';
import { color, colorDark, fontFamily, flat, protoColor, radius, type } from '../theme/tokens';
import Svg, { Circle } from 'react-native-svg';
import { Tappable } from './Tappable';
import { BandScrollView } from './BandScrollView';
import { useFramed, useInsets, useIslandStage } from './Chrome';
import { CheckIcon, DollarIcon, HourglassIcon, PinIcon } from './Icons';
import { AppIcon, LogoMark } from './Logo';
import { LiquidGroup, LiquidPill } from './LiquidGlass';
import { LiquidPane } from './LiquidPane';
import { useReduceMotion } from './stepMotion';
import { BreakWheel, TimePill, TimesEditor, TimeWheel, WheelUnder } from './TimesEditor';
import { Button, Gap, press, Row, T } from './ui';

/* =========================================================
   Sheets
   ========================================================= */

/**
 * 0 → 1 entrance for sheets and toasts. With Reduce Motion on it starts at 1:
 * the sheet or toast simply appears, with no slide and no fade.
 */
function useEnter(duration: number) {
  const reduce = useReduceMotion();
  const [v] = useState(() => new Animated.Value(reduce ? 1 : 0));
  useEffect(() => {
    if (reduce) {
      v.setValue(1);
      return;
    }
    Animated.timing(v, {
      toValue: 1,
      duration,
      easing: Easing.bezier(0.2, 0.8, 0.2, 1),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [v, duration, reduce]);
  return v;
}

export function SheetShell({
  onClose,
  children,
  scroll,
}: {
  onClose: () => void;
  children: ReactNode;
  /** Long content (editing a load's stops) scrolls inside the sheet. */
  scroll?: boolean;
}) {
  const { footerBottom } = useInsets();
  const reduce = useReduceMotion();
  const fade = useEnter(180);
  const up = useEnter(220);
  // Glass, as Your times: it slides up solid, and once it's still the frost comes on under it and
  // the solid fades away. A fade on the sheet or on anything round it stops the blur reaching the
  // page (the page showed through sharp, then snapped to frost), and a blur under a moving sheet
  // is redone every frame (what made Your times choppy on the phone).
  const [still, setStill] = useState(reduce);
  const [solid] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (reduce) return;
    const t = setTimeout(() => setStill(true), 240);
    return () => clearTimeout(t);
  }, [reduce]);
  useEffect(() => {
    if (!still) return;
    Animated.timing(solid, { toValue: 0, duration: reduce ? 0 : 160, easing: Easing.inOut(Easing.quad), useNativeDriver: Platform.OS !== 'web' }).start();
  }, [still, solid, reduce]);
  return (
    <View style={[StyleSheet.absoluteFill, styles.scrimFrame]}>
      {/* The dim behind, faded on its own layer: faded round the sheet, it stopped the glass. */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.scrimDim, { opacity: fade }]} />
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      {/* Keeps text fields (the fleet-manager message) above the iOS keyboard. */}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboard}>
        <Animated.View
          // Not clipped to a squircle: its glass is (see Squircles, glassFrame).
          // dataSet is React Native Web's data-* attributes; native ignores it.
          {...({ dataSet: { squircle: 'none' } } as object)}
          style={[
            styles.sheet,
            { paddingBottom: footerBottom },
            { transform: [{ translateY: up.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] },
          ]}
        >
          {/* Glass: a sheet floats over the page (glass is for what floats), as Your times does. */}
          {still ? <LiquidPane radius={radius.sheet} topOnly /> : null}
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.sheetSolid, { opacity: solid }]} />
          <View style={styles.grab} />
          {scroll ? (
            <BandScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={styles.sheetScroll}>
              {children}
            </BandScrollView>
          ) : (
            children
          )}
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

const SEND_TITLE: Record<MessageStep, string> = {
  sent: 'Send your claim to dispatch',
  asked: 'Message your fleet manager',
  payroll: 'Write to payroll',
};

function MessageSheet({ text, ids, step }: { text: string; ids: string[]; step: MessageStep }) {
  const { a } = useStore();
  // The message grows to its full length and the sheet scrolls, so there's one scroll area
  // (with the rubber band) rather than a box scrolling inside a box.
  const [boxH, setBoxH] = useState(0);

  async function send(how: 'sms' | 'share' | 'copy') {
    try {
      if (how === 'sms') {
        // Opens the phone's own Messages app with the claim filled in.
        await Linking.openURL('sms:?&body=' + encodeURIComponent(text));
      } else if (how === 'share' && (Platform.OS !== 'web' || typeof navigator.share === 'function')) {
        const r = await Share.share({ message: text });
        if (r.action === Share.dismissedAction) return;
      } else {
        await Clipboard.setStringAsync(text);
        a.toast('Copied. Paste it into your driver messaging app.');
      }
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return;
    }
    a.claimMessageSent(ids, step);
  }

  return (
    <SheetShell onClose={a.closeSheet} scroll>
      <T v="h2">{SEND_TITLE[step]}</T>
      <Gap h={8} />
      <T v="bodySmall">
        Edit anything before you send. It opens your own messaging app, so it goes out from you, not from Docket.
      </T>
      <Gap h={12} />
      <TextInput
        multiline
        value={text}
        onChangeText={a.setSheetText}
        scrollEnabled={false}
        onContentSizeChange={(e) => setBoxH(Math.ceil(e.nativeEvent.contentSize.height))}
        style={[styles.textarea, boxH ? { height: Math.max(260, boxH) } : null]}
        textAlignVertical="top"
        accessibilityLabel="Message"
      />
      <Gap h={12} />
      <Button label="Send as text" onPress={() => send('sms')} />
      <Gap h={8} />
      <Row style={{ gap: 6 }}>
        <Button label="Share…" variant="quiet" small style={styles.flex} onPress={() => send('share')} />
        <Button label="Copy" variant="quiet" small style={styles.flex} onPress={() => send('copy')} />
      </Row>
    </SheetShell>
  );
}

type FixOpen = 'arrive' | 'leave' | 'brk' | null;

/**
 * Figma C6 Fix a time: reachable from every auto-logged time and every Undo toast. Built from
 * Your times' own parts (Edward, 4 Dec: "make sure this page is like my system"): each time is a
 * pill that opens the wheel under its row. It was −/+ steppers in a boxed list with 1px lines,
 * hours of taps to move a time far, under a line saying "tap any time" that a tap didn't do.
 * A stop that runs past midnight gets a day on the wheel, which is what "Left on" stepped.
 */
function FixSheet({ draft: start, id }: { draft: FixDraft; id?: string }) {
  const { s, a } = useStore();
  // The way out when Docket started a stop it shouldn't have (testing: "give users a way out").
  // Only while a stop runs; two taps, like "Remove it" in Your stops, so it's never by accident.
  const [sure, setSure] = useState(false);
  const [draft, setDraft] = useState<FixDraft>(start);
  const [open, setOpen] = useState<FixOpen>(null);
  const [shown] = useState(() => new Animated.Value(1));
  // The stop these times belong to, and "now" on its clock: today's, or one in history (its
  // minutes count from its own midnight).
  const logged = id ? s.history.find((h) => h.id === id) : undefined;
  const [openedAt] = useState(() => Date.now());
  const now = logged ? Math.floor((openedAt - logged.dayStart) / 60000) : s.now;
  const stop: Stop = applyFix(logged ? { ...s.stop, dayStart: logged.dayStart, arrive: logged.arrive, leave: logged.leave, checkin: null, brk: logged.brk } : s.stop, draft);
  const at = stopTime(stop, now);
  const set = (d: FixDraft, moved: 'arrive' | 'leave') => setDraft(orderDraft(d, now, moved));
  const toggle = (k: Exclude<FixOpen, null>) => {
    tick();
    setSure(false);
    setOpen(open === k ? null : k);
  };
  const row = (k: Exclude<FixOpen, null>, label: string, text: string, wheel: ReactNode) => (
    <View key={k}>
      <View style={styles.fixRow}>
        <T v="body" c={color.sub}>
          {label}
        </T>
        <TimePill text={text} on={open === k} shown={shown} label={`${label}, ${text}`} onPress={() => toggle(k)} />
      </View>
      <WheelUnder shown={open === k} segment="none" rail={false}>
        {wheel}
      </WheelUnder>
    </View>
  );
  return (
    <SheetShell onClose={a.closeSheet}>
      <T v="h2">Fix a time</T>
      <Gap h={6} />
      <T v="bodySmall">
        {id ? 'Set the day and time you really left.' : 'Tap a time to change it. Your location’s times stay on record.'}
      </T>
      <Gap h={12} />
      {row(
        'arrive',
        'Arrived',
        at(draft.arrive),
        <TimeWheel value={draft.arrive} now={now} stop={stop} name="Arrived" onChange={(m) => set({ ...draft, arrive: m }, 'arrive')} onSet={() => setOpen(null)} />,
      )}
      {draft.leave != null
        ? row(
            'leave',
            'Left',
            at(draft.leave),
            <TimeWheel value={draft.leave} now={now} stop={stop} name="Left" onChange={(m) => set({ ...draft, leave: m }, 'leave')} onSet={() => setOpen(null)} />,
          )
        : null}
      {row(
        'brk',
        'Off-duty break',
        draft.brk ? dur(draft.brk) : 'None',
        <BreakWheel value={draft.brk} onChange={(m) => setDraft({ ...draft, brk: m })} onSet={() => setOpen(null)} />,
      )}
      <Gap h={20} />
      <Button label="Done" onPress={() => a.saveFix(draft, id)} />
      {!id && (s.stop.phase === 'arriving' || s.stop.phase === 'dock') ? (
        <Button
          label={sure ? 'Tap again to cancel this stop' : 'Not a real stop? Cancel it'}
          variant="text"
          onPress={() => {
            if (!sure) return setSure(true);
            a.closeSheet();
            a.cancelArrival();
          }}
        />
      ) : null}
    </SheetShell>
  );
}

/** Figma C2 Arrival check: first visit only. Once confirmed, the place starts on its own (E1). */
function ArrivalSheet() {
  const { s, a } = useStore();
  const arrive = s.stop.arrive ?? s.now;
  const r = s.rules;
  return (
    <SheetShell onClose={() => {}}>
      <T v="h2">Loading or unloading at {placeOf(s.load).name}?</T>
      <Gap h={8} />
      <T v="body" c={color.sub}>
        You’ve been parked here 30 min. If yes, your wait counts from {clock(arrive)}, when you pulled in.
      </T>
      <Gap h={16} />
      <View style={styles.details}>
        <T v="body">
          {r.start === 'appt' ? `Appointment ${clock(apptOf(s.stop))} · ` : ''}
          {durShort(r.free)} free time, then {rateShort(r.rate)}
        </T>
      </View>
      <Gap h={24} />
      <Button label="Yes, count it" onPress={a.confirmArrival} />
      <Button label="Not a stop" variant="text" onPress={a.cancelArrival} />
    </SheetShell>
  );
}

/** Location saw the driver drive away from a live stop. */
function LeftSheet({ at }: { at: number }) {
  const { s, a } = useStore();
  const d = new Date(at);
  return (
    <SheetShell onClose={a.stillHere}>
      <T v="h2">Did you leave {placeOf(s.load).short}?</T>
      <Gap h={6} />
      <T v="bodySmall">Your location moved away from the facility at {clock(d.getHours() * 60 + d.getMinutes())}.</T>
      <Gap h={16} />
      <Button
        label="Yes, I left"
        onPress={() => {
          a.leave(at);
          router.push('/bol');
        }}
      />
      <Button label="I’m still here" variant="text" onPress={a.stillHere} />
    </SheetShell>
  );
}

/**
 * Toasts appear without focus moving to them, so screen reader users would miss
 * them. Say the text once when it appears. (iOS ignores live regions; Android
 * and web get one too.)
 */
function useAnnounce(text: string) {
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(text);
  }, [text]);
}

/**
 * The toasts' surface: the tab bar's liquid glass, as a capsule the size of the toast (Edward,
 * 3 Dec: every notification floats, so every one is glass). The row sets the size; the glass is
 * drawn behind it once it's measured, and taps pass through it to the page except on actions.
 */
function GlassToast({ style, pass, children }: { style: Animated.WithAnimatedValue<StyleProp<ViewStyle>>; pass?: boolean; children: ReactNode }) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      pointerEvents="box-none"
      style={style}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        const w = Math.round(width), h = Math.round(height);
        if (!box || box.w !== w || box.h !== h) setBox({ w, h });
      }}
    >
      {box ? (
        <View style={styles.toastGlass} pointerEvents="none">
          <LiquidGroup>
            <LiquidPill w={box.w} h={box.h} pass />
          </LiquidGroup>
        </View>
      ) : null}
      <View style={styles.toastRow} pointerEvents={pass ? 'box-none' : 'auto'}>
        {children}
      </View>
    </Animated.View>
  );
}

/** Figma E1 Undo toast: after an automatic start at a known place. */
function UndoToast({ text }: { text: string }) {
  const { a } = useStore();
  const up = useEnter(200);
  useAnnounce(`${text}. Fix or Undo available.`);
  return (
    <GlassToast
      style={[
        styles.undo,
        {
          opacity: up.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }),
          transform: [{ translateY: up.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }],
        },
      ]}
    >
      <Text style={[type.bodyStrong, styles.undoText]}>{text}</Text>
      <Tappable highlight="fade" accessibilityRole="button" accessibilityLabel="Fix the arrival time" onPress={a.openFix} hitSlop={10} give={1} style={press.hit}>
        {({ lit }) => <Text style={[type.labelSmall, { color: lit ? color.onSignal : color.ink }]}>Fix</Text>}
      </Tappable>
      <Tappable highlight="fade" accessibilityRole="button" accessibilityLabel="Undo, this isn't a stop" onPress={a.cancelArrival} hitSlop={10} give={1} style={press.hit}>
        {({ lit }) => <Text style={[type.labelSmall, { color: lit ? color.onSignal : color.signal }]}>Undo</Text>}
      </Tappable>
    </GlassToast>
  );
}

/**
 * Bottom of the screen, or the top while a sheet is open so it never covers the sheet's buttons.
 * A white card with the glass edge and lift, ink text and the lime hourglass of the logo: black on
 * white reads at 16:1, and it never merges with the ink buttons it floats over.
 */
function Toast({ text, atTop, undo }: { text: string; atTop?: boolean; undo?: () => void }) {
  const up = useEnter(200);
  useAnnounce(undo ? `${text} Undo available.` : text);
  return (
    <GlassToast
      pass={!undo}
      style={[
        styles.toast,
        atTop && styles.toastTop,
        {
          opacity: up.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }),
          transform: [{ translateY: up.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }],
        },
      ]}
    >
      <LogoMark height={18} />
      <Text style={[type.bodySmall, styles.toastText]}>{text}</Text>
      {undo ? (
        <Tappable highlight="fade" accessibilityRole="button" accessibilityLabel="Undo" onPress={undo} hitSlop={10} give={1} style={press.hit}>
          {({ lit }) => <Text style={[type.labelSmall, { color: lit ? color.onSignal : color.signal }]}>Undo</Text>}
        </Tappable>
      ) : null}
    </GlassToast>
  );
}

/* =========================================================
   Dynamic Island / Live Activity (simulated)
   ========================================================= */

function useIslandContent() {
  const { s } = useStore();
  const stg = useIslandStage();
  const copy = islandCopy(stg, s.stop, s.now, s.rules, placeOf(s.load));
  return copy ? { ...copy, stg } : null;
}

/**
 * Off: matches iOS, which hides an app's own Live Activity while that app is open. Prototype
 * only: open the web build with ?island in the URL to show it in the frame for design review.
 */
const OPEN_APP_SHOWS_ACTIVITY =
  typeof window !== 'undefined' && !!window.location && new URLSearchParams(window.location.search).has('island');

const ISLAND = {
  idle: { w: 126, h: 37, r: 19 },
  live: { w: 250, h: 37, r: 19 },
  // Under iOS's 160pt cap for an expanded Live Activity, near enough.
  expanded: { w: 369, h: 160, r: 44 },
  expandedAction: { w: 369, h: 136, r: 44 },
};

/** Lime as a fill behind dark text: the same in both themes. */
const LIME = '#D4F54C';
const ON_LIME = '#1C1C1C';

/** Free time draining, as a ring: the compact island's lead while pay hasn't started. */
function Ring({ left, size = 20 }: { left: number; size?: number }) {
  const sw = 3;
  const rr = (size - sw) / 2;
  const len = 2 * Math.PI * rr;
  return (
    <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
      <Circle cx={size / 2} cy={size / 2} r={rr} stroke={protoColor.islandOff} strokeWidth={sw} fill="none" />
      <Circle
        cx={size / 2} cy={size / 2} r={rr} stroke={colorDark.ink} strokeWidth={sw} fill="none"
        strokeDasharray={`${len} ${len}`} strokeDashoffset={len * (1 - left)} strokeLinecap="round"
      />
    </Svg>
  );
}

const STEP_ICONS = [PinIcon, CheckIcon, HourglassIcon, DollarIcon];

/**
 * The stop's timeline, sideways (Edward, 2 Dec): the same four points as the Today card, each a
 * column with its dot centered, so a line between two dots is the right half of one column and
 * the left half of the next. White line: free time. Lime: paid.
 */
function Timeline({ c, dark }: { c: IslandCopy; dark: boolean }) {
  const ink = dark ? colorDark.ink : color.ink;
  const sub = dark ? colorDark.sub : color.sub;
  const track = dark ? '#3A3A3C' : color.raise2;
  const half = (seg: Seg | undefined, second: boolean) => {
    if (!seg) return <View style={styles.tlHalf} />;
    const f = Math.min(1, Math.max(0, second ? seg.fill * 2 - 1 : seg.fill * 2));
    return (
      <View style={[styles.tlHalf, { backgroundColor: track }]}>
        <View style={{ width: `${f * 100}%`, height: '100%', backgroundColor: seg.lime ? LIME : ink }} />
      </View>
    );
  };
  const dot = (state: StepState, i: number) => {
    const Icon = STEP_ICONS[i];
    const lime = i === 3 && (state === 'now' || state === 'done');
    const fill = lime ? LIME : state === 'done' ? ink : 'transparent';
    const edge = state === 'next' || state === 'skipped' ? track : fill;
    const glyph = lime ? ON_LIME : state === 'done' ? (dark ? '#000000' : color.bg) : sub;
    return (
      <View style={[styles.tlDot, { backgroundColor: fill, borderColor: edge }]}>
        <Icon c={glyph} size={13} />
      </View>
    );
  };
  return (
    <View style={styles.tl}>
      {c.steps.map((st, i) => (
        <View key={st.label} style={styles.tlCol}>
          <View style={styles.tlRow}>
            {half(c.segs[i - 1], true)}
            {dot(st.state, i)}
            {half(c.segs[i], false)}
          </View>
          <Text numberOfLines={1} style={[styles.tlLabel, { color: st.state === 'next' || st.state === 'skipped' ? sub : ink }]}>
            {st.label}
          </Text>
          <Text numberOfLines={1} style={[styles.tlTime, { color: st.state === 'now' ? LIME : sub }]}>
            {st.time || (st.state === 'skipped' ? 'Not tapped' : ' ')}
          </Text>
        </View>
      ))}
    </View>
  );
}

/**
 * The expanded island and the lock screen card share this shape: a small label over the big
 * number, one fact on the right, then the timeline (or, once you've left, the BOL button);
 * the lock card adds where underneath. `dark` is the island (always black); otherwise it takes the lock card's colors.
 */
function ActivityBody({ c, dark }: { c: IslandCopy; dark: boolean }) {
  const ink = dark ? colorDark.ink : color.ink;
  const sub = dark ? colorDark.sub : color.sub;
  return (
    <View style={styles.abody}>
      <View style={styles.abodyTop}>
        <View style={styles.abodyMain}>
          <Text numberOfLines={1} style={[styles.aLabel, { color: sub }]}>{c.label}</Text>
          <Text style={[type.numberM, styles.aValue, { color: c.valueLime && dark ? LIME : ink }]}>{c.value}</Text>
        </View>
        <View style={styles.abodyMeta}>
          <Text style={[styles.aLabel, { color: sub }]}>{c.metaLabel}</Text>
          <Text style={[styles.aMeta, { color: ink }]}>{c.meta}</Text>
        </View>
      </View>
      {c.action ? (
        <View style={styles.aAction}>
          <Text style={styles.aActionText}>{c.action}</Text>
        </View>
      ) : (
        <Timeline c={c} dark={dark} />
      )}
      {/* The island is glanced at in the cab: where you are goes, so the timeline can be read.
          The lock screen card has the room and keeps it. */}
      {dark ? null : <Text numberOfLines={1} style={[styles.aLine, { color: sub }]}>{c.line}</Text>}
    </View>
  );
}

function Island() {
  const { ui, a } = useStore();
  const framed = useFramed();
  const insets = useSafeAreaInsets();
  // The app's own Live Activity never shows in the island while the app is open
  // (iOS hides it in the foreground), so inside the app the island stays the
  // plain hardware pill. The Live Activity shows on the simulated lock screen.
  const live = useIslandContent();
  const content = OPEN_APP_SHOWS_ACTIVITY ? live : null;
  const stg = content?.stg ?? 0;
  const mode = !content ? 'idle' : ui.expanded ? (content.action ? 'expandedAction' : 'expanded') : 'live';

  const [w] = useState(() => new Animated.Value(ISLAND.idle.w));
  const [h] = useState(() => new Animated.Value(ISLAND.idle.h));
  const [r] = useState(() => new Animated.Value(ISLAND.idle.r));
  const [showExp] = useState(() => new Animated.Value(0));
  // Like the real island, it gives a little under the finger, so a tap reads as one.
  const [down, setDown] = useState(false);
  const reduce = useReduceMotion();
  useEffect(() => {
    const t = ISLAND[mode];
    // Reduce Motion: jump straight to the new island shape, no grow or bounce.
    if (reduce) {
      w.setValue(t.w);
      h.setValue(t.h);
      r.setValue(t.r);
      showExp.setValue(mode === 'live' || mode === 'idle' ? 0 : 1);
      return;
    }
    const cfg = { duration: 350, easing: Easing.bezier(0.2, 0.9, 0.25, 1.1), useNativeDriver: false };
    Animated.parallel([
      Animated.timing(w, { toValue: t.w, ...cfg }),
      Animated.timing(h, { toValue: t.h, ...cfg }),
      Animated.timing(r, { toValue: t.r, ...cfg }),
      Animated.timing(showExp, { toValue: mode === 'live' || mode === 'idle' ? 0 : 1, duration: 200, delay: mode === 'live' || mode === 'idle' ? 0 : 120, useNativeDriver: false }),
    ]).start();
  }, [mode, w, h, r, showExp, reduce]);

  // On a real phone the hardware island is already there: hide ours when idle.
  if (!framed && mode === 'idle') return null;

  function onPress() {
    if (!stg) return;
    if (!ui.expanded) return a.setExpanded(true);
    a.setExpanded(false);
    // The island's line already asks ("Tap to snap your signed BOL"), so straight to the camera.
    if (stg === 4) router.push('/bol?go=1');
    else if (stg <= 3) router.navigate('/today');
  }

  const top = framed ? 11 : Math.max(8, insets.top) + 4;
  const width = !framed && (mode === 'expanded' || mode === 'expandedAction') ? '94%' : w;

  return (
    <Animated.View style={[styles.island, { top, width, height: h, borderRadius: r, borderCurve: 'continuous' }, down && styles.islandDown]}>
      <Pressable
        style={styles.islandPress}
        onPress={onPress}
        onPressIn={() => setDown(true)}
        onPressOut={() => setDown(false)}
        accessibilityRole="button"
        accessibilityLabel={content ? `Docket Live Activity: ${content.label}, ${content.value}. ${content.metaLabel} ${content.meta}. ${content.action ? `${content.action}. ` : ''}${content.line}` : 'Live Activity'}
      >
        {content ? (
          <>
            <Animated.View
              style={[styles.compact, { opacity: showExp.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}
            >
              {/* During free time a draining ring leads (how much is left, at a glance); after
                  that the logo, as on a real Live Activity. */}
              <View style={styles.lead}>
                {content.progress != null ? <Ring left={content.progress} /> : <LogoMark height={22} />}
              </View>
              <Text style={[styles.islandVal, { color: content.compactLime ? LIME : colorDark.ink }]}>{content.compact}</Text>
            </Animated.View>
            <Animated.View style={[styles.exp, { opacity: showExp }]}>
              <ActivityBody c={content} dark />
            </Animated.View>
          </>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

/** Figma E2 / E3: interactive Live Activity, answered without unlocking (iOS 17+). */
function LockActivity({
  title,
  line,
  value,
  buttons,
  top,
}: {
  title: string;
  line: string;
  value?: string;
  buttons: { label: string; onPress: () => void; primary?: boolean }[];
  /** Pinned to the top (E4 banner) instead of above the bottom of the lock screen. */
  top?: boolean;
}) {
  const { s } = useStore();
  return (
    <View style={[styles.lockCard, styles.lockActivity, top && styles.lockActivityTop]}>
      <Text style={[type.labelSmall, { color: color.sub }]}>Docket · {placeOf(s.load).name}</Text>
      <View style={styles.lockActivityRow}>
        <View style={{ gap: 2 }}>
          <T v="bodyStrong">{title}</T>
          <T v="bodyTiny">{line}</T>
        </View>
        {value ? <T v="numberM" style={{ fontVariant: ['tabular-nums'] }}>{value}</T> : null}
      </View>
      <View style={styles.lockButtons}>
        {buttons.map((b) => (
          <Pressable
            key={b.label}
            accessibilityRole="button"
            onPress={b.onPress}
            style={({ pressed }) => [styles.lockButton, { backgroundColor: b.primary ? color.signal : color.raise2 }, pressed && press.give]}
          >
            <Text style={[type.labelSmall, { color: b.primary ? color.signalInk : color.ink }]}>{b.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function LockScreen() {
  const { s, a } = useStore();
  const content = useIslandContent();
  const st = s.stop;
  const arrive = st.arrive ?? s.now;
  const appt = apptOf(st);

  // E2: first visit, pulled in with the phone locked.
  const arrival =
    st.phase === 'arriving' ? (
      <LockActivity
        title="Loading here?"
        line={`Pulled in ${clock(arrive)}${s.rules.start === 'appt' ? ` · appointment ${clock(appt)}` : ''}`}
        buttons={[
          { label: 'Yes, start', primary: true, onPress: a.confirmArrival },
          {
            label: 'Not a stop',
            onPress: () => {
              a.cancelArrival();
              a.setLock(false);
            },
          },
        ]}
      />
    ) : null;

  // E3: free time running and not checked in yet.
  const checkIn =
    st.phase === 'dock' && content?.stg === 1 && st.checkin == null ? (
      <LockActivity
        title="Free time left"
        line={`${content.metaLabel} ${content.meta}`}
        value={content.compact}
        buttons={[{ label: 'I checked in', primary: true, onPress: a.checkIn }]}
      />
    ) : null;

  return (
    <Pressable
      style={[StyleSheet.absoluteFill, styles.lockRoot]}
      onPress={() => a.setLock(false)}
      accessibilityRole="button"
      accessibilityLabel="Simulated lock screen. Unlock"
    >
      <LinearGradient colors={[protoColor.lockTop, protoColor.lockBottom]} style={styles.lock}>
        <Text style={styles.lockDate}>{headerDate(s.stop, TODAY_LABEL)}</Text>
        <Text style={styles.lockClock}>{clockBare(s.now)}</Text>
        {arrival ?? checkIn ?? (content ? (
          <View style={styles.lockCard}>
            <Row style={{ justifyContent: 'flex-start', gap: 8 }}>
              <AppIcon size={24} />
              <T v="labelSmall">Docket · {placeOf(s.load).name}</T>
            </Row>
            <Gap h={12} />
            <ActivityBody c={content} dark={false} />
          </View>
        ) : null)}
        <Text style={styles.lockHint}>Simulated lock screen · tap to unlock</Text>
      </LinearGradient>
    </Pressable>
  );
}

/** Figma E4: "Hey Siri, I checked in" with the phone on a dash mount. */
function SiriScreen() {
  const { s, a } = useStore();
  const c = stopCalc(s.stop, s.now, s.rules);
  return (
    <Pressable style={[StyleSheet.absoluteFill, styles.lockRoot]} onPress={a.closeSiri} accessibilityLabel="Close">
      <LinearGradient colors={[protoColor.lockTop, protoColor.lockBottom]} style={styles.lock}>
        <Text style={styles.lockDate}>{headerDate(s.stop, TODAY_LABEL)}</Text>
        <Text style={styles.lockClock}>{clockBare(s.now)}</Text>
        <LockActivity
          top
          title={`Checked in · ${clock(s.stop.checkin ?? s.now)}`}
          line={`${placeOf(s.load).name} · free time ends ${clock(c.freeEnd)}`}
          buttons={[{ label: 'Undo', onPress: a.undoCheckIn }]}
        />
        <Text style={[type.h2, styles.siriQuote]}>“Hey Siri, I checked in”</Text>
        <Text style={styles.lockHint}>Simulated Siri · tap to close</Text>
      </LinearGradient>
    </Pressable>
  );
}

/** Everything that floats over the screens. Render once, inside the phone. */
export function Overlays() {
  const { s, ui, a } = useStore();
  const path = usePathname();
  return (
    <>
      {/* Answered on the lock screen first; unlocking without answering leaves it here, unconfirmed. */}
      {s.stop.phase === 'arriving' && path === '/today' && !ui.lock ? <ArrivalSheet /> : null}
      {ui.sheet?.kind === 'message' ? <MessageSheet text={ui.sheet.text} ids={ui.sheet.ids} step={ui.sheet.step} /> : null}
      {ui.sheet?.kind === 'fix' ? <FixSheet draft={ui.sheet.draft} id={ui.sheet.id} /> : null}
      {ui.sheet?.kind === 'left' && !ui.lock ? <LeftSheet at={ui.sheet.at} /> : null}
      {ui.times && !ui.lock ? <TimesEditor from={ui.times.from} /> : null}
      {ui.undo && !ui.sheet && !ui.lock ? <UndoToast key={ui.undo} text={ui.undo} /> : null}
      {ui.toast ? <Toast key={ui.toast} text={ui.toast} atTop={!!ui.sheet} undo={ui.toastUndo ? a.undoRemove : undefined} /> : null}
      <Island />
      {/* The lock screen covers the whole app, island included (like v1). */}
      {ui.lock ? <LockScreen /> : null}
      {ui.siri ? <SiriScreen /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  keyboard: { width: '100%', maxHeight: '92%' },
  sheetScroll: { flexGrow: 0, flexShrink: 1 },
  scrimFrame: { zIndex: 40, justifyContent: 'flex-end' },
  scrimDim: { backgroundColor: protoColor.scrim },
  // The sheet as it slides, before its glass comes on.
  sheetSolid: { backgroundColor: color.bg, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, borderCurve: 'continuous' },
  sheet: {
    width: '100%',
    maxHeight: '100%',
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingTop: 10,
    paddingHorizontal: 20,
  },
  grab: { width: 36, height: 5, borderRadius: 3, borderCurve: 'continuous', backgroundColor: color.line, alignSelf: 'center', marginBottom: 14 },
  textarea: {
    ...type.bodySmall,
    fontSize: 15,
    lineHeight: 22,
    color: color.ink,
    minHeight: 260,
    borderRadius: 18, borderCurve: 'continuous',
    ...flat,
    padding: 14,
  },
  // On the sheet itself, no box or lines: a label and its time pill, as in Your times.
  fixRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52 },
  stepPressed: { backgroundColor: color.signal },
  // The rules page's stepper button (RuleEditor stepBtn): a 52 by 44 pill, since every button is
  // a pill. It was a rounded square.
  details: { ...flat, borderRadius: 14, borderCurve: 'continuous', padding: 14 },
  undo: { position: 'absolute', left: 16, right: 16, bottom: 96, zIndex: 60 },
  undoText: { flex: 1, minWidth: 0, color: color.ink },
  lockRoot: { zIndex: 55 },
  lockActivity: { gap: 12 },
  lockActivityTop: { position: 'absolute', top: 60, left: 16, right: 16, width: 'auto', marginTop: 0, marginBottom: 0 },
  siriQuote: { color: color.bg, marginTop: 'auto', marginBottom: 'auto', textAlign: 'center' },
  lockActivityRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  lockButtons: { flexDirection: 'row', gap: 8 },
  lockButton: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: 999 },
  toastTop: { bottom: 'auto', top: 60 },
  toast: { position: 'absolute', left: 20, right: 20, bottom: 96, zIndex: 60 },
  toastGlass: { position: 'absolute', top: 0, left: 0 },
  // A capsule: 52 tall with one line, so 20 at the ends clears the curve.
  toastRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 14, paddingHorizontal: 20 },
  toastText: { flex: 1, minWidth: 0, fontSize: 15, color: color.ink },
  island: {
    position: 'absolute',
    alignSelf: 'center',
    zIndex: 50,
    backgroundColor: protoColor.island,
    overflow: 'hidden',
  },
  islandPress: { flex: 1 },
  islandDown: { transform: [{ scale: 0.96 }] },
  compact: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 6,
    paddingRight: 14,
  },
  lead: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center' },
  islandVal: {
    fontFamily: fontFamily.medium,
    fontSize: 17,
    color: color.signal,
    fontVariant: ['tabular-nums'],
  },
  // The numbers sit beside the camera, where iOS puts an expanded activity's leading/trailing.
  exp: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, paddingTop: 14, paddingHorizontal: 24, paddingBottom: 14 },
  expText: { flex: 1, minWidth: 0, marginLeft: 12 },
  islandSub: { fontFamily: fontFamily.regular, fontSize: 13, color: protoColor.islandSub },
  abody: { flex: 1, gap: 10 },
  abodyTop: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  abodyMain: { flex: 1, minWidth: 0, gap: 2 },
  abodyMeta: { alignItems: 'flex-end', gap: 2, paddingBottom: 3 },
  aLabel: { fontFamily: fontFamily.medium, fontSize: 13, lineHeight: 16 },
  aValue: { fontVariant: ['tabular-nums'] },
  aMeta: { fontFamily: fontFamily.semibold, fontSize: 17, lineHeight: 22, fontVariant: ['tabular-nums'] },
  tl: { flexDirection: 'row', marginHorizontal: -6 },
  tlCol: { flex: 1, alignItems: 'center', gap: 3 },
  tlRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  tlHalf: { flex: 1, height: 3, overflow: 'hidden' },
  tlDot: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  tlLabel: { fontFamily: fontFamily.medium, fontSize: 13, lineHeight: 16, marginTop: 3 },
  tlTime: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 16, fontVariant: ['tabular-nums'] },
  aAction: { height: 40, borderRadius: 20, borderCurve: 'continuous', backgroundColor: LIME, alignItems: 'center', justifyContent: 'center' },
  aActionText: { fontFamily: fontFamily.semibold, fontSize: 15, color: ON_LIME },
  aLine: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 16, marginTop: 'auto' },
  lock: { flex: 1, alignItems: 'center', paddingTop: 70, paddingHorizontal: 16, zIndex: 55 },
  lockDate: { fontFamily: fontFamily.semibold, fontSize: 21, color: color.bg },
  lockClock: {
    fontFamily: fontFamily.semibold,
    fontSize: 96,
    lineHeight: 96,
    letterSpacing: -2,
    color: color.bg,
    fontVariant: ['tabular-nums'],
  },
  lockCard: {
    marginTop: 'auto',
    marginBottom: 120,
    width: '100%',
    backgroundColor: color.bg,
    borderRadius: 24, borderCurve: 'continuous',
    paddingVertical: 16,
    paddingHorizontal: 18,
  },
  lockHint: { position: 'absolute', bottom: 40, fontFamily: fontFamily.regular, fontSize: 14, color: color.bg },
});
