/**
 * Things drawn on top of the current screen: bottom sheets, the toast, and the
 * simulated Dynamic Island + lock screen Live Activity (Figma node 144:223).
 */
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { router, usePathname } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  KeyboardAvoidingView,
  Linking,
  PanResponder,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
  type ViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { clock, clockBare, dur, durShort, rateShort } from '../logic/format';
import { TODAY_LABEL } from '../logic/sampleData';
import { headerDate } from '../logic/history';
import { placeOf } from '../logic/state';
import { islandCopy, type IslandCopy } from '../logic/island';
import { applyFix, apptOf, orderDraft, stopCalc, stopTime, type FixDraft, type Stop } from '../logic/stop';
import { tick } from '../logic/haptics';
import { useStore, type MessageStep } from '../state/AppStore';
import { color, colorDark, fontFamily, flat, isDark, protoColor, radius, type } from '../theme/tokens';
import Svg, { Circle } from 'react-native-svg';
import { Tappable } from './Tappable';
import { BandScrollView } from './BandScrollView';
import { useFramed, useInsets, useIslandStage } from './Chrome';
import { CameraFillIcon, CloseIcon, FlashlightIcon, ShareIcon } from './Icons';
import { SideTimeline, type RailPalette } from './Timeline';
import { SPRING_MS, springEase, SYSTEM_SPRING_RN } from './spring';
import { holdPictures } from './motionHold';
import { LogoMark } from './Logo';
import { SystemAlert } from './SystemAlert';
import { askAlwaysOnce } from '../state/askLocation';
import { GlassTuneCtx, NO_TUNE, ON_DARK_TINT, type GlassTune } from './backdrop';
import { LiquidGroup, LiquidPill } from './LiquidGlass';
import { useReduceMotion } from './stepMotion';
import { RollText } from './RollText';
import { BreakWheel, TimePill, TimesEditor, TimeWheel, WheelUnder } from './TimesEditor';
import { Button, Gap, noFocusRing, press, T } from './ui';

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

/**
 * Glass sitting in a sheet: no lift (Edward, 5 Dec: "too much drop shadow?"). The lift (8pt down,
 * 24pt blur, 40% black) is for glass floating over content that scrolls under it; on the X of an
 * iOS 26 sheet, measured on his reference, the sheet is the same tone right up to the glass.
 */
const IN_SHEET: GlassTune = { ...NO_TUNE, ...ON_DARK_TINT, lift: '0 0 0 transparent' };

/**
 * Every sheet's top, as iOS draws it (Edward, 5 Dec, from the Claude app's own sheet): the grabber,
 * then a row with a round close button on the left and the title centred. Both work: X closes, and
 * the top drags the sheet down, closing it past a third of its height or on a flick, springing back
 * otherwise. Tapping the scrim still closes it too.
 */
/** Inside a sheet: run an action after the sheet has slid away (an answer that ends the sheet). */
const SheetClose = createContext<(then: () => void) => void>((then) => then());
export const useSheetClose = () => useContext(SheetClose);

export function SheetShell({
  onClose,
  title,
  children,
  scroll,
}: {
  onClose: () => void;
  /** Short, like a navigation title ("Fix a time"); the sheet's question or heading goes below. */
  title: string;
  children: ReactNode;
  /** Long content (editing a load's stops) scrolls inside the sheet. */
  scroll?: boolean;
}) {
  const { footerBottom } = useInsets();
  const reduce = useReduceMotion();
  const fade = useEnter(180);
  const native = Platform.OS !== 'web';
  const [drag] = useState(() => new Animated.Value(0));
  const [h, setH] = useState(0);
  // The sheet comes up whole from below the screen on the system spring, opaque all the way: it
  // used to open at half opacity, 40pt low, so the page showed through it for six frames (Edward,
  // 8 Dec). It stays hidden only until its height is known, so the spring starts off-screen.
  // Held from the first render: the X's glass asks for its picture as it mounts, before the
  // sheet has a height, and that picture (several hundred ms) froze the rise (profiled, 8 Dec).
  const [rise] = useState(() => {
    if (!reduce) holdPictures(SPRING_MS + 600);
    return new Animated.Value(reduce ? 0 : 1);
  });
  const risen = useRef(false);
  useEffect(() => {
    if (!h || risen.current) return;
    risen.current = true;
    if (reduce) return rise.setValue(0);
    // The glass's picture of the page (a few hundred ms on the main thread) waits for the rise:
    // taken during it, the sheet moved one frame in three (claim clip, 8 Dec).
    holdPictures(SPRING_MS + 200);
    // The system spring, as a curve over time (see springEase).
    Animated.timing(rise, { toValue: 0, duration: SPRING_MS, easing: springEase, useNativeDriver: native }).start();
  }, [h, reduce, rise, native]);
  // Down and away, then whatever closing means. iOS lets a sheet go on a soft ease, not a 200ms
  // drop; the scrim fades out with it (Edward, 8 Dec: the arrival sheet just vanished).
  const closeThen = useCallback(
    (then: () => void) => {
      if (reduce) return then();
      // The ease's tail is a few px off-screen for the last ~100ms; hand over once the sheet is
      // effectively gone, so the screen behind doesn't sit stale waiting for it.
      let done = false;
      const go = () => {
        if (done) return;
        done = true;
        then();
      };
      holdPictures(520);
      const timer = setTimeout(go, 220);
      Animated.timing(drag, { toValue: h || 600, duration: 320, easing: Easing.bezier(0.32, 0.72, 0, 1), useNativeDriver: native }).start(() => {
        clearTimeout(timer);
        go();
      });
    },
    [reduce, drag, h, native],
  );
  const close = useCallback(() => closeThen(onClose), [closeThen, onClose]);
  const pan = useMemo(() => {
    const back = () => Animated.spring(drag, { toValue: 0, ...SYSTEM_SPRING_RN, useNativeDriver: native }).start();
    return PanResponder.create({
      // Claims a press on the top itself (not on X, which claims its own first), so a mouse drag
      // works as well as a finger.
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_e, g) => g.dy > 4 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_e, g) => drag.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_e, g) => (g.dy > (h || 600) / 3 || g.vy > 0.8 ? close() : back()),
      onPanResponderTerminate: back,
    });
  }, [drag, h, close, native]);
  // On the web, a dialog: focus moves into it and Tab stays inside it, as it does on the phone with
  // accessibilityViewIsModal (WCAG 2.4.3: Tab reached Mark paid and Back behind the sheet).
  const sheetRef = useRef<ViewInstance>(null);
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  }, [close]);
  useEffect(() => {
    if (native) return;
    const el = sheetRef.current as unknown as HTMLElement | null;
    if (!el) return;
    const within = (root: Element | null) =>
      root
        ? Array.from(root.querySelectorAll<HTMLElement>('button, [role="button"], input, textarea, select, a[href], [tabindex]:not([tabindex="-1"])')).filter(
            (e) => !e.hasAttribute('disabled') && e.getClientRects().length > 0,
          )
        : [];
    // The prototype's Apple Watch, beside the phone on a wide screen, is another device: the
    // phone's dialog doesn't cover it. So Tab goes round the dialog and the watch together, and
    // a keyboard can still answer on the watch while the phone asks (WCAG 2.1.1).
    const focusables = () => [...within(el), ...within(document.querySelector('[aria-label="Docket on Apple Watch"]'))];
    const before = document.activeElement as HTMLElement | null;
    // Focus goes to the dialog itself, not its first button: on the X it drew the browser's
    // focus ring around the glass on every open, which iOS never shows (Edward, 8 Dec). Tab from
    // here reaches the X first, and a screen reader still lands in the dialog.
    el.setAttribute('tabindex', '-1');
    el.style.outline = 'none';
    const t = setTimeout(() => el.focus({ preventScroll: true }), 50);
    const onKey = (e: KeyboardEvent) => {
      // Escape closes it, as a dialog does (with Tab held inside, it's the keyboard's way out,
      // WCAG 2.1.2).
      if (e.key === 'Escape') {
        e.preventDefault();
        closeRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const f = focusables();
      if (!f.length) return;
      // Step through the list ourselves: the watch isn't next to the dialog in the page, so the
      // browser's own next stop would leave both.
      const i = f.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      const next = i === -1 ? (e.shiftKey ? f.length - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + f.length) % f.length;
      // On the watch, let the browser bring the stop into view: the Claims page is below the first.
      f[next].focus({ preventScroll: !f[next].closest('[aria-label="Docket on Apple Watch"]') });
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      before?.focus?.();
    };
  }, [native]);
  return (
    <View style={[StyleSheet.absoluteFill, styles.scrim]}>
      {/* Only the dim fades as the sheet goes; the sheet stays solid (Edward, 8 Dec: fading the
          whole layer let the tab bar show through the sheet on its way down). */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.dim, { opacity: Animated.multiply(fade, drag.interpolate({ inputRange: [0, h || 600], outputRange: [1, 0], extrapolate: 'clamp' })) }]}
      />
      {/* The scrim closes on a tap, but isn't a control of its own: the X is (it was an unnamed
          full-screen tab stop on the web, WCAG 4.1.2). */}
      <Pressable style={StyleSheet.absoluteFill} onPress={close} accessible={false} focusable={false} />
      {/* Keeps text fields (the fleet-manager message) above the iOS keyboard. */}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboard}>
        <Animated.View
          ref={sheetRef}
          accessibilityViewIsModal
          {...(native ? null : ({ role: 'dialog', 'aria-modal': true, 'aria-label': title, dataSet: { glassbackdrop: '1' } } as object))}
          onLayout={(e) => setH(e.nativeEvent.layout.height)}
          style={[
            styles.sheet,
            { paddingBottom: footerBottom },
            {
              opacity: h || reduce ? 1 : 0,
              transform: [{ translateY: Animated.add(Animated.multiply(rise, h + 40), drag) }],
            },
          ]}
        >
          <View {...pan.panHandlers} style={styles.sheetTop}>
            <View style={styles.grab} />
            <View style={styles.sheetHead}>
              {/* Liquid glass, like the X on iOS 26 sheets (Edward's reference, 5 Dec): the
                  system's glass, the same as the Back pill, over the sheet. It was a flat grey disc. */}
              <View style={styles.closeBtn}>
                <View style={StyleSheet.absoluteFill} pointerEvents="none">
                  <GlassTuneCtx.Provider value={IN_SHEET}>
                    <LiquidGroup>
                      <LiquidPill w={44} h={44} pass />
                    </LiquidGroup>
                  </GlassTuneCtx.Provider>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  onPress={close}
                  hitSlop={8}
                  style={({ pressed }) => [styles.closeHit, pressed && styles.closePressed]}
                >
                  {/* Out of the sheet's picture: the glass sits on the sheet it bends, so it bent
                      a picture of its own X into a chrome ball (Edward, 8 Dec). */}
                  <View {...({ dataSet: { noglass: '1' } } as object)}>
                    <CloseIcon c={color.ink} size={16} />
                  </View>
                </Pressable>
              </View>
              <T v="bodyStrong" style={styles.sheetTitle} numberOfLines={1} accessibilityRole="header">
                {title}
              </T>
              <View style={styles.closeSpace} />
            </View>
          </View>
          {scroll ? (
            <BandScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={styles.sheetScroll}>
              <SheetClose.Provider value={closeThen}>{children}</SheetClose.Provider>
            </BandScrollView>
          ) : (
            <SheetClose.Provider value={closeThen}>{children}</SheetClose.Provider>
          )}
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

const SEND_TITLE: Record<MessageStep, string> = {
  sent: 'Send claim',
  asked: 'Message fleet manager',
  payroll: 'Write to payroll',
};

function MessageSheet({ text, ids, step }: { text: string; ids: string[]; step: MessageStep }) {
  const { s, a } = useStore();
  // The message grows to its full length and the sheet scrolls, so there's one scroll area
  // (with the rubber band) rather than a box scrolling inside a box.
  const [boxH, setBoxH] = useState(0);
  // Claims and follow-ups go to the fleet manager, typed once here and kept (Edward, 5 Dec: a
  // driver sends this after most stops, and picked who to send it to every time). Payroll is
  // someone else, so that message has no To.
  const toFleet = step !== 'payroll';
  const [to, setTo] = useState(s.fleetContact ?? '');
  const [toFocus, setToFocus] = useState(false);
  const [msgFocus, setMsgFocus] = useState(false);
  const route = toFleet ? contactRoute(to) : null;

  async function send(how: 'direct' | 'share') {
    try {
      if (how === 'direct' && route) {
        a.setFleetContact(to);
        // Your own Messages or Mail, with the claim filled in and the fleet manager as the recipient.
        await Linking.openURL(
          route.kind === 'sms'
            ? `sms:${route.to}${Platform.OS === 'ios' || Platform.OS === 'web' ? '&' : '?'}body=${encodeURIComponent(text)}`
            : `mailto:${route.to}?subject=${encodeURIComponent(SEND_TITLE[step])}&body=${encodeURIComponent(text)}`,
        );
      } else if (Platform.OS !== 'web' || typeof navigator.share === 'function') {
        // The share sheet: Messages, Mail, the company's app, and Copy for apps that aren't in it.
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
    <SheetShell onClose={a.closeSheet} title={SEND_TITLE[step]} scroll>
      {toFleet ? (
        <>
          <T v="bodySmall">To</T>
          <Gap h={6} />
          <TextInput
            value={to}
            onChangeText={(v) => {
              setTo(v);
              a.setFleetContact(v);
            }}
            onFocus={() => setToFocus(true)}
            onBlur={() => setToFocus(false)}
            placeholder="Fleet manager’s phone or email"
            placeholderTextColor={color.sub}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="emailAddress"
            accessibilityLabel="To: fleet manager’s phone or email"
            style={[styles.toInput, toFocus && styles.fieldFocus]}
          />
          <Gap h={16} />
        </>
      ) : null}
      {/* Labelled like the To field, so it reads as a field you can change; the line saying so goes. */}
      <T v="bodySmall">Message</T>
      <Gap h={6} />
      <TextInput
        multiline
        value={text}
        onChangeText={a.setSheetText}
        onFocus={() => setMsgFocus(true)}
        onBlur={() => setMsgFocus(false)}
        scrollEnabled={false}
        onContentSizeChange={(e) => setBoxH(Math.ceil(e.nativeEvent.contentSize.height))}
        style={[styles.textarea, boxH ? { height: Math.max(200, boxH) } : null, msgFocus && styles.fieldFocus]}
        textAlignVertical="top"
        accessibilityLabel="Message"
      />
      <Gap h={16} />
      {/* With a number or email: one tap, to them. Without: the share sheet. The other way stays
          under it either way. */}
      {route ? (
        <>
          <Button label={route.kind === 'sms' ? 'Text it' : 'Email it'} onPress={() => send('direct')} />
          <Button label="Send another way" variant="text" onPress={() => send('share')} />
        </>
      ) : (
        <>
          {/* The share icon, not an ellipsis (Edward, 6 Dec): iOS marks a button that opens the share
              sheet with square.and.arrow.up; "Send…" is the Mac's menu convention. */}
          <Button label="Send" icon={(c) => <ShareIcon c={c} size={18} />} onPress={() => send('share')} />
          {/* The second line's room is kept, unseen, so typing the last digit of a number doesn't
              make the sheet jump up a line (Edward, 8 Dec). */}
          <View style={styles.keepRoom} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" {...({ 'aria-hidden': true } as object)}>
            <Button label="Send another way" variant="text" disabled onPress={() => {}} />
          </View>
        </>
      )}
    </SheetShell>
  );
}

/** A typed recipient as somewhere to send: ten US digits text, an address with an @ emails. */
function contactRoute(raw: string): { kind: 'sms' | 'mail'; to: string } | null {
  const v = raw.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return { kind: 'mail', to: v };
  const d = v.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  return d.length === 10 ? { kind: 'sms', to: `+1${d}` } : null;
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
    <SheetShell onClose={a.closeSheet} title="Fix a time">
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
      {/* A stop in history: removing it is part of editing its record, as deleting is at the
          foot of editing an event in Calendar. It was a third loose link at the foot of the claim
          page (Edward, 6 Dec). Two taps, like Cancel above. */}
      {logged ? (
        <Button
          label={sure ? 'Tap again to remove this stop' : 'Not a real stop? Remove it'}
          variant="text"
          onPress={() => {
            if (!sure) return setSure(true);
            a.closeSheet();
            a.removeLogged(logged.id);
            if (router.canDismiss()) router.dismissAll();
            router.navigate('/paycheck');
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
    <SheetShell onClose={() => a.hideArrival(s.stop.arrive)} title={placeOf(s.load).name}>
      <T v="h2">Loading or unloading here?</T>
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
      {/* Your first real stop is when Always matters: the next one should be noticed with Docket
          closed. iOS offers Always only as this second step (askLocation.ts). */}
      <ArrivalAnswers />
    </SheetShell>
  );
}

/** The arrival sheet's answers: the sheet slides away, then the stop starts (or doesn't). */
function ArrivalAnswers() {
  const { s, a } = useStore();
  const closeThen = useSheetClose();
  return (
    <>
      <Button
        label="Yes, count it"
        onPress={() =>
          closeThen(() => {
            a.confirmArrival();
            if (s.location === 'always') void askAlwaysOnce(a);
          })
        }
      />
      <Button label="Not a stop" variant="text" onPress={() => closeThen(a.cancelArrival)} />
    </>
  );
}

/** Location saw the driver drive away from a live stop. */
function LeftSheet({ at }: { at: number }) {
  const { s, a } = useStore();
  const d = new Date(at);
  return (
    <SheetShell onClose={a.stillHere} title={placeOf(s.load).name}>
      <T v="h2">Did you leave?</T>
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

/**
 * Apple's sizes for a 393pt-wide iPhone (HIG, Live Activities, Specifications): each compact
 * side at most 52.33 wide, expanded 371 wide and 84–160 tall. The compact island was a fixed 250
 * and covered the clock and signal (Edward, 7 Dec); iOS sizes it to its content, as
 * narrow as it can be, with both sides the same width so it stays balanced.
 */
const ISLAND = {
  idle: { w: 126, h: 37, r: 19 },
  live: { w: 126 + 2 * 52.33, h: 37, r: 19 },
  expanded: { w: 371, h: 160, r: 44 },
  expandedAction: { w: 371, h: 136, r: 44 },
};
const SIDE_MAX = 52.33;
/** From the island's edge to the content, concentric with its 19 corner. */
const SIDE_EDGE = 9;
/** The ring and logo, as DocketActivity draws them (18 and 20). */
const LEAD = 20;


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

/** The timeline's colours: the island is black whatever the theme; the lock card takes the theme. */
const ISLAND_PAL: RailPalette = { ink: colorDark.ink, sub: colorDark.sub, faint: 'rgba(255,255,255,0.55)', line: '#3A3A3C', bg: '#000000' };
const themePal = (): RailPalette => ({ ink: color.ink, sub: color.sub, faint: color.faint, line: color.line, bg: color.slab });

/**
 * The expanded island and the lock screen card share this shape: a small label over the big
 * number, one fact on the right, then the timeline (or, once you've left, the BOL button);
 * the lock card adds where underneath. `dark` is the island (always black); otherwise it takes the lock card's colors.
 */
function ActivityBody({ c, dark, lead, action }: { c: IslandCopy; dark: boolean; lead?: ReactNode; action?: { label: string; onPress?: () => void } }) {
  const pal = dark ? ISLAND_PAL : themePal();
  // Lime on the lock card too when it's dark, as the island and DocketActivity's banner draw it
  // (Edward, 7 Dec: white there, lime in the island). Lime on a light card fails contrast.
  const lime = c.valueLime && (dark || isDark);
  const act = action ?? (c.action ? { label: c.action } : null);
  return (
    <View style={styles.abody}>
      {/* One row of small text, then the one big number (Edward, 7 Dec: the fact on the right was
          its own label-over-number at a smaller size, two hierarchies side by side). The row is
          what sits beside the camera in the island. */}
      {/* The label over its number, on one left edge (Edward, 7 Dec: the logo pushed the number
          in and under the camera, and the rate sat alone in the far corner). In the island the
          label is what sits beside the camera; the number starts below it. */}
      <View>
        <View style={styles.abodyRow}>
          {lead}
          <StageSwap k={c.label} style={styles.abodyMain}>
            <Text numberOfLines={1} style={[type.bodyTiny, { color: pal.sub }]}>{c.label}</Text>
          </StageSwap>
        </View>
        <View style={[styles.abodyValue, dark && styles.belowCamera]}>
          {/* A new stage's figure comes in with its label (free time left turning into money
              owed); within a stage the figure rolls as it counts, as Today's does. */}
          <StageSwap k={c.valueLime ? "owed" : "left"}>
            <RollText text={c.value} style={[type.numberM, styles.aValue, { color: lime ? color.signal : pal.ink }]} />
          </StageSwap>
          {c.meta ? (
            <Text numberOfLines={1} style={[type.body, { color: pal.sub }]}>
              {c.metaLabel} <Text style={[styles.aMeta, { color: pal.ink }]}>{c.meta}</Text>
            </Text>
          ) : null}
        </View>
      </View>
      {/* The one thing to do, as Today's own button: a pill in the ink colour (lime is money). */}
      {act ? (
        <Button
          label={act.label}
          small
          onPress={act.onPress}
          style={{ backgroundColor: pal.ink }}
          labelColor={dark ? ISLAND_PAL.bg : color.bg}
        />
      ) : (
        <SideTimeline steps={c.steps} segs={c.segs} pal={pal} />
      )}
      {/* The island is glanced at in the cab: where you are goes, so the timeline can be read.
          The lock screen card has the room and keeps it. */}
      {dark ? null : <Text numberOfLines={1} style={[type.bodyTiny, styles.aLine, { color: pal.sub }]}>{c.line}</Text>}
    </View>
  );
}

/**
 * The Live Activity turning from one stage to the next (free time left to detention started): the
 * old words drift up and fade as the new ones rise into place, over 420ms, the motion Today's big
 * figure makes at the same moment (Swap). The old look is the last one drawn, kept as it was. It
 * plays only on a change while the card is up, and under Reduce Motion the new one is simply there.
 */
function StageSwap({ k, children, style }: { k: string | number; children: ReactNode; style?: object }) {
  const reduce = useReduceMotion();
  const last = useRef<{ k: string | number; el: ReactNode } | null>(null);
  const [from, setFrom] = useState<{ el: ReactNode; tick: number } | null>(null);
  const [p] = useState(() => new Animated.Value(1));
  // Before the screen draws, so the new look never shows a frame on its own first. Runs after
  // every render on purpose, to keep the last look drawn; it sets state only when `k` changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const was = last.current;
    last.current = { k, el: children };
    if (!was || was.k === k || reduce) return;
    p.stopAnimation();
    p.setValue(0);
    setFrom((f) => ({ el: was.el, tick: (f?.tick ?? 0) + 1 }));
  });
  useEffect(() => {
    if (!from) return;
    let anim: Animated.CompositeAnimation | null = null;
    const raf = requestAnimationFrame(() => {
      anim = Animated.timing(p, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' });
      anim.start(({ finished }) => {
        if (finished) setFrom(null);
      });
    });
    return () => {
      cancelAnimationFrame(raf);
      anim?.stop();
    };
  }, [from, p]);
  return (
    <View style={style}>
      <Animated.View
        style={
          from
            ? {
                opacity: p.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 0.15, 1] }),
                transform: [{ translateY: p.interpolate({ inputRange: [0, 1], outputRange: [STAGE_DRIFT, 0] }) }],
              }
            : null
        }
      >
        {children}
      </Animated.View>
      {from ? (
        <Animated.View
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          style={[
            StyleSheet.absoluteFill,
            {
              opacity: p.interpolate({ inputRange: [0, 0.55, 1], outputRange: [1, 0, 0] }),
              transform: [{ translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, -STAGE_DRIFT] }) }],
            },
          ]}
        >
          {from.el}
        </Animated.View>
      ) : null}
    </View>
  );
}
/** As far as Swap's block drifts, scaled to these smaller words: a third of the big figure's line. */
const STAGE_DRIFT = 12;

function Island() {
  const { ui, a } = useStore();
  const framed = useFramed();
  const insets = useSafeAreaInsets();
  // The app's own Live Activity never shows in the island while the app is open
  // (iOS hides it in the foreground), so inside the app the island stays the
  // plain hardware pill. The Live Activity shows on the simulated lock screen.
  const live = useIslandContent();
  // A logged stop has ended its Live Activity, and iOS takes an ended one out of the island at
  // once; only the lock screen keeps the card (HIG, Live Activities).
  const content = OPEN_APP_SHOWS_ACTIVITY && live && live.stg !== 5 ? live : null;
  const stg = content?.stg ?? 0;
  const mode = !content ? 'idle' : ui.expanded ? (content.action ? 'expandedAction' : 'expanded') : 'live';
  // The trailing text's width sets both sides (balanced), up to iOS's 52.33.
  const [trailW, setTrailW] = useState(0);
  const side = Math.min(SIDE_MAX, Math.max(LEAD, trailW) + SIDE_EDGE);
  const liveW = ISLAND.idle.w + 2 * side;

  const [w] = useState(() => new Animated.Value(ISLAND.idle.w));
  const [h] = useState(() => new Animated.Value(ISLAND.idle.h));
  const [r] = useState(() => new Animated.Value(ISLAND.idle.r));
  const [showExp] = useState(() => new Animated.Value(0));
  // Like the real island, it gives a little under the finger, so a tap reads as one.
  const [down, setDown] = useState(false);
  const reduce = useReduceMotion();
  useEffect(() => {
    const t = mode === 'live' ? { ...ISLAND.live, w: liveW } : ISLAND[mode];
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
  }, [mode, liveW, w, h, r, showExp, reduce]);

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
                {content.progress != null ? <Ring left={content.progress} size={18} /> : <LogoMark height={LEAD} />}
              </View>
              <Text
                numberOfLines={1}
                onLayout={(e) => setTrailW(Math.ceil(e.nativeEvent.layout.width))}
                style={[styles.islandVal, { color: content.compactLime ? color.signal : colorDark.ink }]}
              >
                {content.compact}
              </Text>
            </Animated.View>
            <Animated.View style={[styles.exp, { opacity: showExp }]}>
              <ActivityBody
                c={content}
                dark
                action={content.action ? { label: content.action, onPress: content.stg === 1 ? a.checkIn : () => router.push('/bol?go=1') } : undefined}
              />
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
  const { s, a, ui } = useStore();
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

  // E3: free time running and not checked in yet. The same card as every other stage, with the
  // button where the timeline goes (as "Add your BOL" is): it was its own layout, which jumped
  // to the standard one once you tapped (Edward, 7 Dec).
  const checkIn = st.phase === 'dock' && content?.stg === 1 && st.checkin == null;
  // A toast while locked stays on the Lock Screen as a notification until unlocking, as iOS keeps it.
  const [note, setNote] = useState<string | null>(ui.toast ?? null);
  if (ui.toast && ui.toast !== note) setNote(ui.toast);

  return (
    <Pressable
      style={[StyleSheet.absoluteFill, styles.lockRoot]}
      onPress={() => a.setLock(false)}
      accessibilityRole="button"
      accessibilityLabel="Simulated lock screen. Unlock"
    >
      <LockWallpaper />
      <View style={styles.lock}>
        <Text style={styles.lockDate}>{lockDate(s.stop)}</Text>
        <GlassClock text={clockBare(s.now)} />
        {/* iOS lays the Live Activity at the foot of the Lock Screen, with notifications under it. */}
        <View style={styles.lockStack}>
          {arrival ?? (content ? (
            <View style={styles.lockCard}>
              <ActivityBody
                c={content}
                dark={false}
                lead={<LogoMark height={14} />}
                action={checkIn ? { label: 'I checked in', onPress: a.checkIn } : undefined}
              />
            </View>
          ) : null)}
          {note ? <LockNotification text={note} /> : null}
        </View>
        {/* iOS's quick actions, the flashlight and the camera, in glass at the foot. Shown, not working. */}
        <View style={[styles.lockAction, styles.lockActionLeft]} pointerEvents="none">
          <FlashlightIcon />
        </View>
        <View style={[styles.lockAction, styles.lockActionRight]} pointerEvents="none">
          <CameraFillIcon />
        </View>
        <Text style={styles.lockHint}>Simulated lock screen · tap to unlock</Text>
        <View style={styles.homeBar} />
      </View>
    </Pressable>
  );
}

/**
 * iOS 26's Glass clock, matched to Edward's own Lock Screen (iPhone, 11 Dec): the numerals are a
 * frosted slab, not clear and not outlined. Inside, the wallpaper is gone, lifted to an even,
 * slightly lighter tone toward the bottom; the edge carries a thin light rim with a soft darker
 * band just inside it, a touch more light along the top. The face is SF Pro Bold at about 68% of
 * the screen's width (Inter Display Bold on the web, which sets the same width at this size).
 */
function GlassClock({ text }: { text: string }) {
  const id = `glass-clock-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  if (Platform.OS !== 'web') return <Text style={styles.lockClock}>{text}</Text>;
  return (
    <View style={styles.clockBox} accessibilityRole="text" accessibilityLabel={text}>
      <svg width="100%" height={CLOCK_BOX} style={{ position: 'absolute', top: 0, left: 0, overflow: 'visible' }} aria-hidden>
        <defs>
          <linearGradient id={`${id}-fill`} gradientUnits="userSpaceOnUse" x1="0" y1="6" x2="0" y2="92">
            <stop offset="0" stopColor="rgb(104,104,108)" />
            <stop offset="1" stopColor="rgb(122,122,126)" />
          </linearGradient>
          <filter id={id} x="-5%" y="-10%" width="110%" height="120%">
            {/* The rim: a thin ring at the edge, lit. */}
            <feMorphology in="SourceAlpha" operator="erode" radius="0.9" result="er" />
            <feComposite in="SourceAlpha" in2="er" operator="out" result="ring" />
            <feGaussianBlur in="ring" stdDeviation="0.35" result="ringSoft" />
            <feFlood floodColor="#fff" floodOpacity="0.14" />
            <feComposite in2="ringSoft" operator="in" result="rim" />
            {/* Just inside the rim, a soft darker band, so the slab reads rounded. */}
            <feMorphology in="SourceAlpha" operator="erode" radius="2.6" result="er2" />
            <feComposite in="er" in2="er2" operator="out" result="band" />
            <feGaussianBlur in="band" stdDeviation="0.9" result="bandSoft" />
            <feComposite in="bandSoft" in2="er" operator="in" result="bandIn" />
            <feFlood floodColor="#000" floodOpacity="0.06" />
            <feComposite in2="bandIn" operator="in" result="inner" />
            {/* A little more light on the upper edges, a little less on the lowest. */}
            <feOffset in="SourceAlpha" dx="-0.5" dy="1.2" result="down" />
            <feComposite in="SourceAlpha" in2="down" operator="out" result="topEdge" />
            <feGaussianBlur in="topEdge" stdDeviation="0.5" result="topSoft" />
            <feFlood floodColor="#fff" floodOpacity="0.08" />
            <feComposite in2="topSoft" operator="in" result="hi" />
            <feOffset in="SourceAlpha" dy="-0.5" result="up" />
            <feComposite in="SourceAlpha" in2="up" operator="out" result="lowEdge" />
            <feFlood floodColor="#000" floodOpacity="0.14" />
            <feComposite in2="lowEdge" operator="in" result="lo" />
            <feMerge>
              <feMergeNode in="SourceGraphic" />
              <feMergeNode in="inner" />
              <feMergeNode in="rim" />
              <feMergeNode in="hi" />
              <feMergeNode in="lo" />
            </feMerge>
          </filter>
        </defs>
        <text
          x="50%"
          y={CLOCK_BASELINE}
          textAnchor="middle"
          fill={`url(#${id}-fill)`}
          filter={`url(#${id})`}
          style={{ fontFamily: LOCK_FONT, fontWeight: 700, fontSize: CLOCK_SIZE }}
        >
          {text}
        </text>
      </svg>
    </View>
  );
}
// Measured off Edward's Lock Screen, in points on a 392-wide screen: the numerals stand 84 tall
// and 268 wide, their baseline 187 from the top.
const CLOCK_SIZE = 113;
const CLOCK_BOX = 96;
const CLOCK_BASELINE = 90.5;

/** The Lock Screen's wallpaper: Edward's pick (8 Dec), full bleed under the clock. */
function LockWallpaper() {
  return (
    // Sized to the screen, not the photo: on the web the image laid out at its own 736 x 1472 and
    // the screen showed a corner of it, about 2x too close (Edward, 8 Dec: cropped wrong).
    <View style={[StyleSheet.absoluteFill, styles.wallBox]} pointerEvents="none">
      <Image source={WALLPAPER} style={styles.wall} resizeMode="cover" />
    </View>
  );
}
const WALLPAPER = require('../../assets/lock-wallpaper.jpg');

/** "Tue Dec 8", as iOS 26 writes the date over the clock (Edward's Lock Screen: "Fri Dec 11"). */
function lockDate(stop: Stop): string {
  const at = new Date(stop.live && stop.dayStart != null ? stop.dayStart : Date.now());
  const wd = at.toLocaleDateString('en-US', { weekday: 'short' });
  const mo = at.toLocaleDateString('en-US', { month: 'short' });
  return `${wd} ${mo} ${at.getDate()}`;
}

/**
 * A notification as iOS shows it on the Lock Screen: the app's icon, its name and "now", the
 * title in bold and the rest under it, on the system's dark material. While locked, the app's
 * own toasts arrive this way instead of as the in-app pill.
 */
function LockNotification({ text }: { text: string }) {
  const cut = text.indexOf('. ');
  const title = cut > 0 ? text.slice(0, cut) : text;
  const body = cut > 0 ? text.slice(cut + 2) : '';
  // It arrives as iOS's do: rising into place as it fades in, while the room it needs opens under
  // the Live Activity, so the card glides up rather than jumping (both on the system spring).
  const reduce = useReduceMotion();
  const [in_] = useState(() => new Animated.Value(reduce ? 1 : 0));
  const [room] = useState(() => new Animated.Value(reduce ? 1 : 0));
  const [h, setH] = useState(0);
  useEffect(() => {
    if (reduce || !h) return;
    Animated.parallel([
      Animated.spring(in_, { toValue: 1, ...SYSTEM_SPRING_RN, useNativeDriver: Platform.OS !== 'web' }),
      Animated.spring(room, { toValue: 1, ...SYSTEM_SPRING_RN, useNativeDriver: false }),
    ]).start();
  }, [in_, room, reduce, h]);
  return (
    // The room: the platter's height and the stack's 8 gap above it, opening from nothing. Laid
    // out at full size but unseen until measured, so it never shows a frame in the wrong place.
    <Animated.View style={[styles.noteRoom, h ? { height: room.interpolate({ inputRange: [0, 1], outputRange: [0, h + NOTE_GAP] }) } : styles.noteMeasure]}>
      <Animated.View
        onLayout={(e) => setH(e.nativeEvent.layout.height)}
        style={[styles.note, { opacity: in_, transform: [{ translateY: in_.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }, { scale: in_.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] }]}
        accessibilityRole="alert"
      >
        <Image source={APP_ICON} style={styles.noteIcon} accessibilityIgnoresInvertColors />
        <View style={styles.noteText}>
          <View style={styles.noteHead}>
            <Text style={styles.noteTitle} numberOfLines={1}>{title}</Text>
            <Text style={styles.noteTime}>now</Text>
          </View>
          {body ? <Text style={styles.noteBody}>{body}</Text> : null}
        </View>
      </Animated.View>
    </Animated.View>
  );
}
/** The Lock Screen stack's gap, which a notification brings with it as it opens. */
const NOTE_GAP = 8;
const APP_ICON = require('../../assets/icon.png');

/** Figma E4: "Hey Siri, I checked in" with the phone on a dash mount. */
function SiriScreen() {
  const { s, a } = useStore();
  const c = stopCalc(s.stop, s.now, s.rules);
  return (
    <Pressable style={[StyleSheet.absoluteFill, styles.lockRoot]} onPress={a.closeSiri} accessibilityLabel="Close">
      <LinearGradient colors={[protoColor.lockTop, protoColor.lockBottom]} style={styles.lock}>
        <Text style={styles.lockDate}>{headerDate(s.stop, TODAY_LABEL)}</Text>
        <GlassClock text={clockBare(s.now)} />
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
      {s.stop.phase === 'arriving' && path === '/today' && !ui.lock && ui.arrivalHiddenAt !== s.stop.arrive ? <ArrivalSheet /> : null}
      {ui.sheet?.kind === 'message' ? <MessageSheet text={ui.sheet.text} ids={ui.sheet.ids} step={ui.sheet.step} /> : null}
      {ui.sheet?.kind === 'fix' ? <FixSheet draft={ui.sheet.draft} id={ui.sheet.id} /> : null}
      {ui.sheet?.kind === 'left' && !ui.lock ? <LeftSheet at={ui.sheet.at} /> : null}
      {ui.times && !ui.lock ? <TimesEditor from={ui.times.from} /> : null}
      {ui.undo && !ui.sheet && !ui.lock ? <UndoToast key={ui.undo} text={ui.undo} /> : null}
      {ui.toast && !ui.lock ? <Toast key={ui.toast} text={ui.toast} atTop={!!ui.sheet} undo={ui.toastUndo ? a.undoRemove : undefined} /> : null}
      <Island />
      <SystemAlert />
      {/* The lock screen covers the whole app, island included (like v1). */}
      {ui.lock ? <LockScreen /> : null}
      {ui.siri ? <SiriScreen /> : null}
    </>
  );
}

/** The system font on iPhone (SF Pro); on the web prototype the nearest open face, Inter Display. */
const LOCK_FONT = Platform.OS === 'web' ? '-apple-system, "SF Pro Display", "Inter Display", "Inter", system-ui, sans-serif' : undefined;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  keyboard: { width: '100%', maxHeight: '92%' },
  sheetScroll: { flexGrow: 0, flexShrink: 1 },
  scrim: { zIndex: 40, justifyContent: 'flex-end' },
  keepRoom: { opacity: 0 },
  wallBox: { overflow: 'hidden' },
  wall: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  dim: { backgroundColor: protoColor.scrim },
  sheet: {
    width: '100%',
    maxHeight: '100%',
    backgroundColor: color.bg,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingTop: 10,
    paddingHorizontal: 20,
  },
  // iOS's grabber: 36 x 5, centred; the whole top (grabber and title row) is the drag handle.
  grab: { width: 36, height: 5, borderRadius: 3, borderCurve: 'continuous', backgroundColor: color.line, alignSelf: 'center', marginBottom: 10 },
  sheetTop: { marginTop: -4, paddingTop: 4, marginBottom: 12 },
  sheetHead: { height: 44, flexDirection: 'row', alignItems: 'center' },
  closeBtn: { width: 44, height: 44 },
  closeHit: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  closePressed: { opacity: 0.6 },
  closeSpace: { width: 44 },
  sheetTitle: { flex: 1, textAlign: 'center', marginHorizontal: 8 },
  // The app's text field (StopsEditor input): 48 tall, chip round, slab.
  toInput: { ...type.body, height: 48, paddingHorizontal: 14, borderRadius: radius.chip, borderCurve: 'continuous', ...flat, color: color.ink, ...noFocusRing },
  fieldFocus: { boxShadow: `inset 0 0 0 2px ${color.ink}` },
  textarea: {
    ...type.bodySmall,
    fontSize: 15,
    lineHeight: 22,
    color: color.ink,
    minHeight: 200,
    ...noFocusRing,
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
    paddingHorizontal: SIDE_EDGE,
  },
  lead: { width: LEAD, height: LEAD, alignItems: 'center', justifyContent: 'center' },
  // As DocketActivity's compact trailing: 14 semibold, tabular.
  islandVal: {
    fontFamily: fontFamily.semibold,
    fontSize: 14,
    color: color.signal,
    fontVariant: ['tabular-nums'],
  },
  // The numbers sit beside the camera, where iOS puts an expanded activity's leading/trailing.
  exp: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, paddingTop: 14, paddingHorizontal: 24, paddingBottom: 14 },
  expText: { flex: 1, minWidth: 0, marginLeft: 12 },
  islandSub: { fontFamily: fontFamily.regular, fontSize: 13, color: protoColor.islandSub },
  abody: { flex: 1, gap: 10 },
  abodyRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  abodyMain: { flex: 1, minWidth: 0 },
  abodyValue: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, marginTop: 2 },
  belowCamera: { marginTop: 8 },
  aValue: { fontVariant: ['tabular-nums'] },
  // The fact's value: the row's size, in ink and semibold, so it reads first in the row.
  aMeta: { fontFamily: fontFamily.semibold, fontVariant: ['tabular-nums'] },
  aLine: { marginTop: 'auto' },
  // The date's top at 72.5 puts its baseline 91.6 from the top, as on Edward's Lock Screen.
  lock: { flex: 1, alignItems: 'center', paddingTop: 72.5, paddingHorizontal: 12, zIndex: 55 },
  wallGlow: {
    position: 'absolute',
    left: '-20%',
    right: '-20%',
    bottom: '-18%',
    height: '55%',
    borderRadius: 9999,
    backgroundColor: 'rgba(255,170,110,0.35)',
    ...(Platform.OS === 'web' ? ({ filter: 'blur(60px)' } as object) : null),
  },
  // iOS's Lock Screen type: the date over a large clock, both white. SF Pro on iPhone (the
  // system font); the web falls back to Inter Display, the nearest open face.
  lockDate: { fontFamily: LOCK_FONT, fontWeight: '600', fontSize: 19.5, lineHeight: 24, color: '#fff' },
  // Native draws the clock as type; the web draws it as glass (GlassClock).
  lockClock: {
    fontFamily: LOCK_FONT,
    fontWeight: '700',
    fontSize: CLOCK_SIZE,
    lineHeight: CLOCK_BOX,
    textAlign: 'center',
    color: 'rgba(255,255,255,0.9)',
  },
  clockBox: { alignSelf: 'stretch', height: CLOCK_BOX },
  // The stack ends 126 from the bottom, clear of the quick actions (Edward's Lock Screen: 23 above them).
  lockStack: { marginTop: 'auto', marginBottom: 126, width: '100%' },
  // Before it's measured: laid out out of the flow and unseen, so the stack doesn't move yet.
  noteMeasure: { position: 'absolute', left: 0, right: 0, opacity: 0 },
  noteRoom: { paddingTop: NOTE_GAP },
  // Measured off Edward's Lock Screen: 53 across, centres 74 in from each side and 76.7 up from the
  // bottom. The same glass as the notification platter, with its darker outer edge.
  lockAction: {
    position: 'absolute',
    bottom: 50.2,
    width: 53,
    height: 53,
    borderRadius: 26.5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.10)',
    ...(Platform.OS === 'web'
      ? ({
          backdropFilter: 'blur(22px) saturate(150%)',
          WebkitBackdropFilter: 'blur(22px) saturate(150%)',
          boxShadow:
            'inset 0 1px 0 rgba(255,255,255,0.28), inset 0 -1px 0 rgba(255,255,255,0.12), inset 0 0 0 1px rgba(255,255,255,0.12), 0 0 0 0.5px rgba(0,0,0,0.45)',
        } as object)
      : null),
  },
  lockActionLeft: { left: 47.5 },
  lockActionRight: { right: 47.5 },
  lockCard: {
    width: '100%',
    backgroundColor: color.bg,
    borderRadius: 24, borderCurve: 'continuous',
    // Apple's standard Live Activity margin on the Lock Screen (HIG).
    padding: 14,
  },
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderRadius: 22,
    borderCurve: 'continuous',
    overflow: 'hidden',
    // iOS 26's notification platter is glass: clear, softly blurred, with a light rim.
    backgroundColor: 'rgba(255,255,255,0.10)',
    ...(Platform.OS === 'web'
      ? ({
          backdropFilter: 'blur(22px) saturate(150%)',
          WebkitBackdropFilter: 'blur(22px) saturate(150%)',
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.28), inset 0 0 0 1px rgba(255,255,255,0.12)',
        } as object)
      : null),
  },
  noteIcon: { width: 38, height: 38, borderRadius: 9, borderCurve: 'continuous' },
  noteText: { flex: 1, minWidth: 0 },
  noteHead: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  noteTitle: { flex: 1, fontFamily: LOCK_FONT, fontWeight: '600', fontSize: 15, color: '#FFFFFF' },
  noteTime: { fontFamily: LOCK_FONT, fontSize: 13, color: 'rgba(255,255,255,0.6)' },
  noteBody: { fontFamily: LOCK_FONT, fontSize: 15, lineHeight: 20, color: 'rgba(255,255,255,0.92)' },
  lockHint: { position: 'absolute', bottom: 30, fontFamily: fontFamily.regular, fontSize: 12, color: 'rgba(255,255,255,0.7)' },
  // Measured off Edward's Lock Screen: 139 wide, centred 9.25 up from the bottom.
  homeBar: { position: 'absolute', bottom: 6.75, width: 139, height: 5, borderRadius: 2.5, backgroundColor: 'rgba(255,255,255,0.9)' },
});
