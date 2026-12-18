import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, BackHandler, Easing, Platform, ScrollView, StyleSheet, Text, View, type ViewInstance } from 'react-native';
import { done as doneTap, tick } from '../logic/haptics';
import { clock, dur, money, rateShort } from '../logic/format';
import { applyFix, dockTimeline, orderDraft, stopCalc, stopTime, weekdayOf, type FixDraft, type Stop } from '../logic/stop';
import { useStore } from '../state/AppStore';
import { color, type } from '../theme/tokens';
import { DRUM_H, DrumBand, DrumColumn } from './Drum';
import { EdgeLight } from './EdgeLight';
import { LiquidPane } from './LiquidPane';
import { useInsets } from './Chrome';
import { settled, SYSTEM_SPRING_RN, stepSpring, type SpringState } from './spring';
import { useReduceMotion } from './stepMotion';
import { Tappable } from './Tappable';
import { RAIL_W, TimelineEventRow } from './Timeline';
import { PlusIcon } from './Icons';
import { Button, Gap } from './ui';
import { GlassEditPill } from './Slab';

/**
 * Your times (Edward, 3 Dec): tap the timeline card on Today and it grows from where it sits to
 * fill the screen. The times you can change turn into pills; tap one and the same drum as free
 * time in onboarding opens under its row. The line under the title says what the change does to
 * the money as you turn it. Done saves; the location's own times stay on record.
 */

type Open = 'arrive' | 'checkin' | 'brk' | null;
type Rect = { x: number; y: number; w: number; h: number };

const GROW_MS = 380;
/**
 * How far Your times has grown, 0 (the card) to 1 (the screen). Shared, so the card on Today can
 * hand over to it: it fades out in the first moments while this layer's own copy takes over.
 */
export const timesShown = new Animated.Value(0);
const web = Platform.OS === 'web';
// The resting card: 20 inside, its "Your times" line 32 tall and 8 above the first event.
const REST_TOP = 20 + 32 + 8;
const CARD_RADIUS = 24;
/**
 * Where it ends: an inset glass sheet, not the whole screen (Edward, 3 Dec: full screen it read
 * flat, since glass shows at its edges and those were the screen's). 8 in from the sides and
 * bottom, its top where the page's content starts, with the dimmed page showing round it.
 */
const SHEET_INSET = 8;
/** How much the page under the sheet is blurred while the glass is up (see the frost below). */
const PAGE_BLUR = 24;
const SHEET_R = 38;
const sheetOf = (W: number, H: number, top: number) => {
  // Its top where the page's content starts, under the status bar and clear of the Dynamic
  // Island (Edward, 18 Dec: 12 above that, it ran up beside the island, over the status bar).
  const y = Math.max(SHEET_INSET, top);
  return { x: SHEET_INSET, y, w: W - SHEET_INSET * 2, h: H - y - SHEET_INSET };
};
/** The content's left and right edge in the sheet: 20 inside it. */
const CX = SHEET_INSET + 20;
// The foot: its buttons (46) and 16 of air above them. (Its note, "Your location's times stay
// on record", went: Done's toast says it. Edward, 3 Dec.)
/** The foot: Done (56), 4, Not a stop (44), with 16 above it clear of the list. */
const FOOT_H = 56 + 4 + 44 + 16;
/** The title row starts 20 in from the sheet's top, as its sides are; Done sits at its top. */
const HEAD_IN = 20;

export function TimesEditor({ from }: { from: Rect }) {
  const { s, a } = useStore();
  const st = s.stop;
  const reduce = useReduceMotion();
  const { top, footerBottom } = useInsets();
  const [draft, setDraft] = useState<FixDraft>(() => ({ arrive: st.arrive ?? s.now, leave: st.leave, brk: st.brk || 0, checkin: st.checkin }));
  const [open, setOpen] = useState<Open>(null);
  // The height of the row the card doesn't have (Add a break, or the break): 48 and 68 as laid
  // out, then as measured.
  const [extraH] = useState(() => new Animated.Value(st.brk ? 68 : 48));
  const [sure, setSure] = useState(false);
  // Up and still: only then is the glass built, so its work never lands mid-motion.
  const [up, setUp] = useState(false);
  const p = timesShown;
  // Web: the frosted glass, faded in once it's up and out before it goes back.
  const [glassIn] = useState(() => new Animated.Value(0));
  const root = useRef<ViewInstance>(null);
  // Where the card is, in this layer's own points: the window rect, less this layer's place,
  // over its scale (the laptop's phone frame shows the app at about 97%).
  const [box, setBox] = useState<{ rect: Rect; W: number; H: number } | null>(null);

  const grow = (to: 0 | 1, then?: () => void) => {
    if (reduce) {
      p.setValue(to);
      then?.();
      return;
    }
    Animated.timing(p, { toValue: to, duration: to ? GROW_MS : 300, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(() => then?.());
  };

  const measure = (W: number, H: number) => {
    root.current?.measureInWindow((rx: number, ry: number, rw: number) => {
      const k = rw && W ? rw / W : 1;
      setBox({ rect: { x: (from.x - rx) / k, y: (from.y - ry) / k, w: from.w / k, h: from.h / k }, W, H });
    });
  };
  useEffect(() => {
    if (box)
      grow(1, () => {
        setUp(true);
        Animated.timing(glassIn, { toValue: 1, duration: reduce ? 0 : 320, easing: Easing.inOut(Easing.quad), useNativeDriver: false }).start();
        AccessibilityInfo.announceForAccessibility('Your times. Tap a time to change it.');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [box != null]);

  const close = (save: boolean) => {
    const saved = save && a.saveTimes(draft);
    if (!save) tick();
    setOpen(null);
    // The glass goes first, then the flat card shape shrinks back into the card. "Times saved"
    // comes once it's there: said at the tap, it sat on Done while Done was still on screen.
    Animated.timing(glassIn, { toValue: 0, duration: reduce ? 0 : 140, easing: Easing.in(Easing.quad), useNativeDriver: false }).start(() =>
      grow(0, () => {
        a.closeTimes();
        if (saved) a.timesSaved();
      }),
    );
  };
  // Android's back closes it, keeping what you set, like Done.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close(true);
      return true;
    });
    return () => sub.remove();
  });

  // The stop as it would be with this draft: the rows, the free-time end and the money follow it.
  const live: Stop = applyFix(st, draft);
  const now = s.now;
  const at = stopTime(live, now);
  const was = stopCalc(st, now, s.rules);
  const c = stopCalc(live, now, s.rules);
  const inDetention = now >= c.freeEnd;
  const fromAppt = s.rules.start === 'appt';
  const set = (d: FixDraft, moved: 'arrive' | 'checkin' | 'leave') => setDraft(orderDraft(d, now, moved));

  // What the change does, said once, in the line under the title.
  const shift = Math.round(c.freeEnd - was.freeEnd);
  const gain = Math.round((c.owed - was.owed) * 100) / 100;
  const status = inDetention ? `${money(c.owed)} so far · ${rateShort(s.rules.rate)}` : `Detention starts ${at(c.freeEnd)} · ${rateShort(s.rules.rate)}`;
  const paid = inDetention || now >= was.freeEnd;
  const delta = paid
    ? gain
      ? `${gain > 0 ? '+' : '−'}${money(Math.abs(gain))}`
      : null
    : shift
      ? `${dur(Math.abs(shift))} ${shift < 0 ? 'sooner' : 'later'}`
      : null;
  // Lime when the change is in your favour (more owed, or detention sooner), red when it isn't.
  const better = paid ? gain > 0 : shift < 0;

  const events = dockTimeline(live, now, s.rules);
  // The weekday only when it's another day than the time now set: with it, the line wrapped its
  // time onto a line of its own.
  const said = (m: number | null | undefined) =>
    m == null ? '' : `Location said ${Math.floor(m / 1440) === Math.floor(draft.arrive / 1440) ? clock(((m % 1440) + 1440) % 1440) : at(m)}`;
  const origArrive = st.edited?.arrive ?? st.arrive;

  // The rows start in the card's column, 20 in from the card, and end in the screen's: the whole
  // list slides left by the card's inset and each time slides right by the rest, both transforms.
  const bw = box ? box.W : 0, bx = box ? box.rect.x : 0, bwid = box ? box.rect.w : 0;
  const x0 = bx + 20 - CX;
  const bodyX = p.interpolate({ inputRange: [0, 1], outputRange: [x0, 0] });
  // Every time's text sits 12 in from its column's edge (a pill's padding); the card's sat on it.
  const timeX = p.interpolate({ inputRange: [0, 1], outputRange: [bx + bwid - 20 - (bw - CX) - x0 + 12, 0] });
  const slide = (node: ReactNode) => <Animated.View style={{ transform: [{ translateX: timeX }] }}>{node}</Animated.View>;
  const plainTime = (e: { time?: string; state: string }, moved?: boolean) =>
    e.time
      ? slide(
          <Text style={[type.body, styles.plainTime, { color: moved ? color.signal : e.state === 'upcoming' ? color.sub : color.ink }]}>{e.time}</Text>,
        )
      : undefined;
  const pill = (k: Exclude<Open, null>, text: string, name: string) => (
    <TimePill
      text={text}
      on={open === k}
      shown={p}
      label={`${name}, ${text}`}
      onPress={() => {
        tick();
        setSure(false);
        setOpen(open === k ? null : k);
      }}
    />
  );

  const rows: ReactNode[] = [];
  // Where a break goes (Edward, 7 Dec): just above the step that's running now, as a break you
  // add is one you've taken up to now, in free time or in detention. Docket keeps only its
  // length, so where it sits changes nothing but how it reads. It sat before the last event,
  // which in free time put it after "Free time ends", in time that hadn't happened.
  const brkAt = (() => {
    const i = events.findIndex((e) => e.state !== 'done');
    return i < 0 ? events.length : i;
  })();
  const hasBrk = draft.brk > 0;
  const railBefore = brkAt > 0 ? events[brkAt - 1].segment : 'none';
  // The liquid rail (Timeline.tsx): each row needs to know whether the rail above it is behind
  // you. Under a break it is: the break is behind you.
  const aboveOf = (i: number) => i > 0 && (i === brkAt && hasBrk ? true : events[i - 1].segment === 'past');
  const breakRow = hasBrk ? (
    <View key="brk">
      <TimelineEventRow
        title="Off-duty break"
        detail={s.rules.breaksCount ? 'Still counts toward your wait' : 'Taken off your wait'}
        state="done"
        segment={brkAt < events.length ? 'past' : 'none'}
        icon="clock"
        trailing={slide(pill('brk', dur(draft.brk), 'Off-duty break'))}
        above={railBefore === 'past'}
      />
      <WheelUnder shown={open === 'brk'} segment={brkAt < events.length ? 'past' : 'none'}>
        <BreakWheel value={draft.brk} onChange={(m) => setDraft({ ...draft, brk: m })} onSet={() => setOpen(null)} />
      </WheelUnder>
    </View>
  ) : (
    <AddBreak
      key="add-brk"
      rail={railBefore}
      onPress={() => {
        tick();
        setSure(false);
        setDraft({ ...draft, brk: 30 });
        setOpen('brk');
      }}
    />
  );
  events.forEach((e, i) => {
    const key = e.title;
    if (i === brkAt) rows.push(breakRow);
    if (e.icon === 'pin') {
      const moved = draft.arrive !== st.arrive;
      rows.push(
        <View key={key}>
          <TimelineEventRow
            {...e}
            detail={moved ? said(origArrive) : e.detail}
            trailing={slide(pill('arrive', at(draft.arrive), 'Arrived'))}
            above={aboveOf(i)}
          />
          <WheelUnder shown={open === 'arrive'} segment={e.segment}>
            <TimeWheel
              value={draft.arrive}
              now={now}
              stop={live}
              name="Arrived"
              onChange={(m) => set({ ...draft, arrive: m }, 'arrive')}
              onSet={() => setOpen(null)}
            />
          </WheelUnder>
        </View>,
      );
    } else if (e.icon === 'check' && draft.checkin != null) {
      rows.push(
        <View key={key}>
          <TimelineEventRow
            {...e}
            trailing={slide(pill('checkin', at(draft.checkin), 'Checked in'))}
            above={aboveOf(i)}
          />
          <WheelUnder shown={open === 'checkin'} segment={e.segment}>
            <TimeWheel
              value={draft.checkin}
              now={now}
              stop={live}
              name="Checked in"
              onChange={(m) => set({ ...draft, checkin: m }, 'checkin')}
              onSet={() => setOpen(null)}
            />
          </WheelUnder>
        </View>,
      );
    } else if (e.icon === 'hourglass') {
      const moved = Math.round(c.freeEnd) !== Math.round(was.freeEnd);
      // The card's own wording, so nothing swaps as it grows; the time turns lime when it moves.
      rows.push(<TimelineEventRow key={key} {...e} trailing={plainTime(e, moved)} above={aboveOf(i)} />);
    } else {
      // Not checked in yet: no "I checked in" button in here, that stays on Today.
      rows.push(<TimelineEventRow key={key} {...e} action={undefined} trailing={plainTime(e)} above={aboveOf(i)} />);
    }
  });
  if (brkAt === events.length) rows.push(breakRow);
  // The break's row is the one row the card doesn't have. Put in at full size from the start,
  // it pushed "Detention" 48 down on the first frame and let it jump back on the last. So the
  // rows under it start where the card has them and make room as the card grows (a transform,
  // off the row's own height: its wheel resizes it, and that mustn't re-render the list), and
  // the row itself comes in once there's room.
  const cut = rows.indexOf(breakRow);
  const tailY = Animated.multiply(extraH, p.interpolate({ inputRange: [0, 1], outputRange: [-1, 0] }));
  // From 0.7: before that the rows under it haven't cleared its plus and its words.
  const extraIn = p.interpolate({ inputRange: [0.7, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  // At rest it's the card you see, not this copy of it: the copy shows from the first moment it
  // moves and is gone the moment it's back. (Nearly clear rather than clear, so the browser has
  // drawn its light once before it shows: at 3x its first drawing came out unmasked, a flash
  // of lime down both sides for a frame.)
  const on = p.interpolate({ inputRange: [0, 0.001], outputRange: [0.01, 1], extrapolate: 'clamp' });

  // How it grows (Edward, 3 Dec: still choppy on the phone). Growing its real size re-laid out every
  // row each frame; a clip-path window and a live blur made Safari re-blur the whole screen each
  // frame. On the web now only transforms and opacity move, which the GPU does alone: a plain card
  // shape scales from the card to the screen, the rows slide, and the frosted glass only fades in
  // once it's up (and out before it goes back). Natively an outer view moves its edges.
  const g = box;
  const W = g?.W ?? 0, H = g?.H ?? 0, R = g?.rect ?? { x: 0, y: 0, w: 0, h: 0 };
  const T = sheetOf(W, H, top);
  // Everything is measured from the sheet's own edges: 20 in at the sides, top and bottom.
  const headTop = T.y + HEAD_IN;
  const listTop = headTop + 46 + 6 + 22 + 18;
  // The buttons 20 above the sheet's bottom, or clear of the home indicator if that's more.
  const footPad = Math.max(H - (T.y + T.h) + 20, footerBottom + 8);
  const rowsY = p.interpolate({ inputRange: [0, 1], outputRange: [R.y + REST_TOP - listTop, 0] });
  const restHead = p.interpolate({ inputRange: [0, 0.25], outputRange: [1, 0], extrapolate: 'clamp' });
  const late = p.interpolate({ inputRange: [0.6, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  // Both heads ride with the card, so neither is ever over anything but the card. The card's own
  // line stays where it is over the rows (it stood still while they slid up under it: "Your
  // times" lay across "Arrived at gate" for the last of the way back). The title keeps its place
  // under the card's top edge (it stood at the top of the screen from the start, over the page's
  // date, while the card was still on its way up), and comes in once it's clear of the rows.
  const restX = p.interpolate({ inputRange: [0, 1], outputRange: [0, -x0] });
  const restY = p.interpolate({ inputRange: [0, 1], outputRange: [0, listTop - (R.y + REST_TOP)] });
  const headY = p.interpolate({ inputRange: [0, 1], outputRange: [R.y - T.y, 0] });
  // Native: the glass shows through as it grows, as before.
  const glass = p.interpolate({ inputRange: [0.1, 0.6], outputRange: [0, 1], extrapolate: 'clamp' });
  const slab = p.interpolate({ inputRange: [0, 0.1, 0.6], outputRange: [1, 1, 0], extrapolate: 'clamp' });
  // Web: the card shape, scaled from the card's rect (top-left origin) to the screen.
  const sx0 = W ? R.w / W : 1, sy0 = H ? R.h / H : 1, sx1 = W ? T.w / W : 1, sy1 = H ? T.h / H : 1;
  const shape = web && g
    ? {
        transform: [
          { translateX: p.interpolate({ inputRange: [0, 1], outputRange: [R.x, T.x] }) },
          { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [R.y, T.y] }) },
          { scaleX: p.interpolate({ inputRange: [0, 1], outputRange: [sx0, sx1] }) },
          { scaleY: p.interpolate({ inputRange: [0, 1], outputRange: [sy0, sy1] }) },
        ],
        opacity: glassIn.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
      }
    : null;
  const glowBox = web && g
    ? {
        left: p.interpolate({ inputRange: [0, 1], outputRange: [R.x, T.x] }),
        top: p.interpolate({ inputRange: [0, 1], outputRange: [R.y, T.y] }),
        width: p.interpolate({ inputRange: [0, 1], outputRange: [R.w, T.w] }),
        height: p.interpolate({ inputRange: [0, 1], outputRange: [R.h, T.h] }),
        borderRadius: p.interpolate({ inputRange: [0, 1], outputRange: [CARD_RADIUS, SHEET_R] }),
      }
    : null;
  const shapeRef = useRef<ViewInstance>(null);
  const frostRef = useRef<ViewInstance>(null);
  useLayoutEffect(() => {
    if (!web || !g) return;
    const layers = Array.from((frostRef.current as unknown as HTMLElement | null)?.querySelectorAll<HTMLElement>('[data-frost]') ?? []);
    // The page under the sheet: everything before Your times in its parent (Today and the tab
    // bar). Chrome leaves parts of a page that sit on their own layers (the profile button, the
    // rolling figures, the tab labels) out of what a backdrop blur sees, so they showed sharp
    // through the glass (Edward, 18 Dec). Blurring the page itself while the glass is up gives
    // every browser the same frosted page; the glass's own blur then softens it further.
    const host = root.current as unknown as HTMLElement | null;
    const under: HTMLElement[] = [];
    for (let n = host?.previousElementSibling; n; n = n.previousElementSibling) if (n instanceof HTMLElement) under.push(n);
    // Never part-way: the frost switches on fully blurred under the solid shape, which then
    // fades off it. A frost fading in showed the page sharp through it (Edward's recording).
    const fade = (v: number) => {
      for (const el of layers) el.style.opacity = v > 0 ? '1' : '0';
      for (const el of under) el.style.filter = v > 0 ? `blur(${PAGE_BLUR}px)` : '';
    };
    fade(0);
    const id = glassIn.addListener(({ value }) => fade(value));
    return () => {
      glassIn.removeListener(id);
      for (const el of under) el.style.filter = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g != null]);
  // Its corners stay round as it scales: the radius is set on the element, divided by the scale.
  useLayoutEffect(() => {
    if (!web || !g) return;
    const el = shapeRef.current as unknown as HTMLElement | null;
    if (!el) return;
    const round = (v: number) => {
      const sx = sx0 + (sx1 - sx0) * v, sy = sy0 + (sy1 - sy0) * v, r = CARD_RADIUS + (SHEET_R - CARD_RADIUS) * v;
      el.style.borderRadius = `${r / sx}px / ${r / sy}px`;
    };
    round((p as unknown as { _value: number })._value ?? 0);
    const id = p.addListener(({ value }) => round(value));
    return () => p.removeListener(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g != null]);
  const nativeWin = !web && g
    ? {
        left: p.interpolate({ inputRange: [0, 1], outputRange: [R.x, T.x] }),
        top: p.interpolate({ inputRange: [0, 1], outputRange: [R.y, T.y] }),
        width: p.interpolate({ inputRange: [0, 1], outputRange: [R.w, T.w] }),
        height: p.interpolate({ inputRange: [0, 1], outputRange: [R.h, T.h] }),
        borderRadius: p.interpolate({ inputRange: [0, 1], outputRange: [CARD_RADIUS, SHEET_R] }),
      }
    : null;
  const nativeInner = !web && g
    ? {
        left: p.interpolate({ inputRange: [0, 1], outputRange: [-R.x, -T.x] }),
        top: p.interpolate({ inputRange: [0, 1], outputRange: [-R.y, -T.y] }),
      }
    : null;

  return (
    <Animated.View
      ref={root}
      style={[StyleSheet.absoluteFill, { opacity: on }]}
      onLayout={(e) => (box ? null : measure(e.nativeEvent.layout.width, e.nativeEvent.layout.height))}
      accessibilityViewIsModal
    >
      {/* The page behind goes dark as the card grows over it. */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.dim, { opacity: p.interpolate({ inputRange: [0, 1], outputRange: [0, 0.45] }) }]} />
      {web ? (
        <>
          {/* The frosted glass, still and full screen: it fades in once the card is up. */}
          {/* Its fade is set on the frost's own layers: on a parent it would stop the blur. */}
          <View ref={frostRef} pointerEvents="none" style={g ? [styles.frost, { left: T.x, top: T.y, width: T.w, height: T.h }] : styles.hidden}>
            <LiquidPane build={up} radius={SHEET_R} />
          </View>

          {/* The card shape that grows: flat, as the card is, until the glass takes over. */}
          <Animated.View ref={shapeRef} pointerEvents="none" style={[g ? styles.shape : styles.hidden, { width: W, height: H }, shape]} />
          {/* The lime light goes with the card the whole way, lit throughout (Edward, 3 Dec: it cut
              out and back in when it only came with the glass). Its own box follows the card's
              edges, so its glow isn't stretched the way a scaled one would be. */}
          <Animated.View pointerEvents="none" style={[g ? styles.glowBox : styles.hidden, glowBox]}>
            <EdgeLight at={0.62} to={1} corner={SHEET_R} />
          </Animated.View>
        </>
      ) : null}
      <Animated.View style={[g ? (web ? styles.fullWin : [styles.win, nativeWin]) : styles.hidden]} pointerEvents="box-none">
        <Animated.View style={[styles.inner, { width: W || '100%', height: H || '100%' }, nativeInner]} pointerEvents="box-none">
        {web ? null : (
          <>
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: glass }]}>
              <LiquidPane build={up} />
              <EdgeLight at={0.82} to={1} corner={SHEET_R} />
            </Animated.View>
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.slab, { opacity: slab }]} />
          </>
        )}

        {/* The card's own line, where the card had it, fading as it grows. */}
        <Animated.View pointerEvents="none" style={[styles.restHead, { top: R.y + 20, left: R.x + 20, width: Math.max(0, R.w - 40), opacity: restHead, transform: [{ translateX: restX }, { translateY: restY }] }]}>
          <Text style={[type.labelSmall, { color: color.sub }]}>Your times</Text>
          <GlassEditPill />
        </Animated.View>

        {/* Full screen: the title, and what your change does. Done is at the foot. */}
        <Animated.View style={[styles.fullHead, { top: headTop, opacity: late, transform: [{ translateY: headY }] }]} pointerEvents={box ? 'box-none' : 'none'}>
          <View style={styles.titleRow}>
            <Text style={[type.h2, { color: color.ink }]} accessibilityRole="header">
              Your times
            </Text>
          </View>
          <Gap h={6} />
          <Text style={[type.bodySmall, { color: color.sub }]} accessibilityLiveRegion="polite">
            {status}
            {delta ? <Text style={[styles.delta, { color: better ? color.signal : color.flag }]}>{` · ${delta}`}</Text> : null}
          </Text>
        </Animated.View>

        <Animated.View style={[styles.body, { top: listTop - 6, bottom: footPad + FOOT_H, transform: [{ translateX: bodyX }, { translateY: rowsY }] }]}>
          <ScrollView
            style={[styles.flex, Platform.OS === 'web' ? ({ overflowX: 'hidden' } as object) : null]}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
          >
            {rows.slice(0, cut)}
            <Animated.View style={{ opacity: extraIn }} onLayout={(e) => extraH.setValue(e.nativeEvent.layout.height)}>
              {breakRow}
            </Animated.View>
            <Animated.View style={{ transform: [{ translateY: tailY }] }}>{rows.slice(cut + 1)}</Animated.View>
          </ScrollView>
        </Animated.View>

        <Animated.View style={[styles.foot, { paddingBottom: footPad, opacity: late }]} pointerEvents={box ? 'box-none' : 'none'}>
          {/* Done at the foot, a full-width pill, as Docket's other main actions are ("Save
              rules", "Add your BOL"), with the rare way out under it as text ("Skip the BOL" sits
              the same way): Edward, 7 Dec. It was a small pill at the top right, the one place in
              the app a main action sat there, over a half-empty screen. */}
          <Button label="Done" onPress={() => close(true)} />
          <Gap h={4} />
          {/* Not a stop in the text buttons' own colour, as Skip the BOL is. Red here broke Docket's
              rule that red means pay came up short, and over the sheet's lime light it read at
              3.5:1 (Edward, 18 Dec). The second tap still guards it. */}
          <View style={styles.pair}>
            <Button
              label={sure ? 'Tap again to cancel' : 'Not a stop'}
              variant="text"
              onPress={() => {
                if (!sure) {
                  tick();
                  return setSure(true);
                }
                doneTap();
                setOpen(null);
                glassIn.setValue(0);
                grow(0, () => {
                  a.closeTimes();
                  a.cancelArrival();
                });
              }}
            />
          </View>
        </Animated.View>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

/** A time you can change: a grey pill, white while its wheel is open. Fades in as the card grows. */
export function TimePill({ text, on, shown, label, onPress }: { text: string; on: boolean; shown: Animated.Value; label: string; onPress: () => void }) {
  // Grey to white, and its text white to dark, as its wheel opens (Edward, 3 Dec: it snapped).
  const reduce = useReduceMotion();
  const [lit] = useState(() => new Animated.Value(on ? 1 : 0));
  useEffect(() => {
    Animated.timing(lit, { toValue: on ? 1 : 0, duration: reduce ? 0 : 180, easing: Easing.out(Easing.quad), useNativeDriver: false }).start();
  }, [on, lit, reduce]);
  return (
    <Tappable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={on ? 'Closes the wheel' : 'Opens a wheel to change it'} onPress={onPress} hitSlop={6} style={styles.pill}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.pillBg, { opacity: shown }]} />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.pillBg, styles.pillOn, { opacity: lit }]} />
      <Animated.Text style={[type.body, styles.pillText, { color: lit.interpolate({ inputRange: [0, 1], outputRange: [color.ink, color.bg] }) }]}>{text}</Animated.Text>
    </Tappable>
  );
}

const UNDER_H = DRUM_H;
/**
 * The 8 between the wheel and the next row. It was a margin outside the wheel's box, where its
 * rail doesn't reach, so the rail broke for 8pt above the next node (Edward, 18 Dec). Now it's
 * inside the box and the rail runs through it.
 */
const UNDER_GAP = 8;

/**
 * The wheel sits under its row, the rail carrying on beside it so the timeline isn't cut. It
 * unfolds: the room under the row opens (the rows below glide down), and the wheel comes down
 * out of the pill and fades in; closing runs back, a little quicker (Edward, 3 Dec).
 */
/**
 * Add a break, in the timeline where the break will go (Edward, 7 Dec): a small open node on
 * the rail with a plus, and the words. Not a pill: it has no container, so no lime press (his
 * rule); it gives a little under the finger. Tapping it puts the break in its place with its
 * wheel open.
 */
function AddBreak({ rail, onPress }: { rail: 'past' | 'upcoming' | 'none'; onPress: () => void }) {
  return (
    <Tappable accessibilityRole="button" accessibilityLabel="Add a break" onPress={onPress} highlight="none" style={styles.addRow}>
      <View style={styles.addRail}>
        {rail === 'none' ? null : <View style={[styles.addLine, { backgroundColor: rail === 'past' ? color.ink : color.line }]} />}
        <View style={styles.addNode}>
          <PlusIcon c={color.ink} size={10} />
        </View>
      </View>
      <Text style={[type.labelSmall, { color: color.ink }]}>Add a break</Text>
    </Tappable>
  );
}

export function WheelUnder({ shown, segment, rail = true, children }: { shown: boolean; segment: 'past' | 'upcoming' | 'none'; rail?: boolean; children: ReactNode }) {
  const reduce = useReduceMotion();
  const [mounted, setMounted] = useState(shown);
  // Mounted as soon as it's asked for (set during render, not in an effect), and kept until it
  // has closed.
  if (shown && !mounted) setMounted(true);
  // With reduced motion it just goes.
  if (!shown && mounted && reduce) setMounted(false);
  const box = useRef<ViewInstance>(null);
  const inner = useRef<ViewInstance>(null);
  const spring = useRef<SpringState>({ x: 0, v: 0 });
  const fadeRef = useRef({ o: 0 });
  const [native] = useState(() => new Animated.Value(0));

  // Opens and closes on the system spring (spring.ts), from wherever it is, so a tap mid-way
  // turns it round smoothly. On the web it's written straight to the page each frame: driven
  // through Animated (six interpolations on the JS thread, React in the loop) it ran at 20-40ms
  // a frame. Its height grows from the top, uncovering the wheel, which drifts the last 12pt
  // down into place. The wheel fades in from 30% to 80% of the height, once the selected row is
  // uncovered (sooner, it was cut in half at full strength); closing, it fades out on its own in
  // ~100ms while the space is still collapsing, so it's never seen squeezed or sliced.
  useLayoutEffect(() => {
    if (!mounted) return;
    const target = shown ? 1 : 0;
    if (Platform.OS !== 'web') {
      const anim = reduce
        ? Animated.timing(native, { toValue: target, duration: 0, useNativeDriver: false })
        : Animated.spring(native, { toValue: target, ...SYSTEM_SPRING_RN, useNativeDriver: false });
      anim.start(({ finished }) => {
        if (finished && !shown) setMounted(false);
      });
      return () => anim.stop();
    }
    const el = box.current as unknown as HTMLElement | null, content = inner.current as unknown as HTMLElement | null;
    if (!el || !content) return;
    const fade = fadeRef.current;
    const apply = (x: number) => {
      const p = Math.max(0, x), q = Math.min(1, p);
      el.style.height = `${(UNDER_H + UNDER_GAP) * p}px`;
      el.style.marginTop = `${-12 * q}px`;
      content.style.opacity = String(Math.min(fade.o, Math.max(0, Math.min(1, (q - 0.3) / 0.5))));
      content.style.transform = `translate3d(0, ${-12 * (1 - q)}px, 0)`;
    };
    const s = spring.current;
    if (reduce) {
      s.x = target;
      s.v = 0;
      fade.o = target;
      apply(target);
      return;
    }
    // Its clock starts on the first frame it's drawn: mounting the drums is a stall (26ms
    // traced), and counted as time gone by, the first visible frame skipped two of the motion.
    let raf = 0, last = -1;
    const tick = (now: number) => {
      const dt = last < 0 ? 1 / 60 : Math.min(1 / 20, (now - last) / 1000);
      stepSpring(s, target, dt);
      fade.o = target + (fade.o - target) * Math.exp(-dt / 0.035);
      last = now;
      if (settled(s, target) && Math.abs(fade.o - target) < 0.002) {
        fade.o = target;
        s.x = target;
        s.v = 0;
        apply(target);
        if (!shown) setMounted(false);
        return;
      }
      apply(s.x);
      raf = requestAnimationFrame(tick);
    };
    apply(s.x);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [shown, mounted, reduce, native]);

  if (!mounted) return null;
  const web = Platform.OS === 'web';
  return (
    <Animated.View
      ref={box}
      style={[
        styles.underBox,
        web
          ? styles.underStart
          : {
              height: native.interpolate({ inputRange: [0, 1], outputRange: [0, UNDER_H + UNDER_GAP], extrapolateLeft: 'clamp' }),
              marginTop: native.interpolate({ inputRange: [0, 1], outputRange: [0, -12], extrapolate: 'clamp' }),
            },
      ]}
    >
      <View style={styles.under}>
        {/* The timeline's rail carries on beside it; a list with no rail (Fix a time) has none. */}
        {rail ? <View style={styles.underRail}>{segment === 'none' ? null : <View style={[styles.underLine, { backgroundColor: segment === 'past' ? color.ink : color.line }]} />}</View> : null}
        <Animated.View
          ref={inner}
          style={[
            styles.flex,
            web
              ? styles.underContentStart
              : {
                  opacity: native.interpolate({ inputRange: [0, 0.3, 0.8, 1], outputRange: [0, 0, 1, 1], extrapolate: 'clamp' }),
                  transform: [{ translateY: native.interpolate({ inputRange: [0, 1], outputRange: [-12, 0], extrapolate: 'clamp' }) }],
                },
          ]}
        >
          {children}
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const HOURS12 = Array.from({ length: 12 }, (_, i) => String(i + 1));
const MINUTES60 = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
const HALF = ['AM', 'PM'];

/**
 * A time of day as hour, minute and AM/PM drums, with a day drum first when the stop runs past
 * midnight. Minutes are counted from the stop's own midnight, so the next day is 24 × 60 on.
 */
export function TimeWheel({ value, now, stop, name, onChange, onSet }: { value: number; now: number; stop: Stop; name: string; onChange: (m: number) => void; onSet: () => void }) {
  const day = Math.floor(value / 1440);
  const inDay = ((value % 1440) + 1440) % 1440;
  const h24 = Math.floor(inDay / 60);
  const mm = inDay % 60;
  const half = h24 >= 12 ? 1 : 0;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const lastDay = Math.floor(now / 1440);
  const firstDay = Math.min(day, Math.floor((stop.arrive ?? now) / 1440));
  const days = Array.from({ length: lastDay - firstDay + 1 }, (_, i) => firstDay + i);
  const showDays = days.length > 1;
  const wk = weekdayOf(stop, now);
  const compose = (d: number, h: number, m: number, pm: number) => {
    const hh = (h % 12) + (pm ? 12 : 0);
    return Math.max(0, Math.min(Math.floor(now), d * 1440 + hh * 60 + m));
  };
  const spoken = `${wk(value)} ${h12}:${String(mm).padStart(2, '0')} ${HALF[half]}`;
  return (
    <View style={styles.wheel}>
      <DrumBand />
      <View style={styles.wheels}>
        {showDays ? (
          <DrumColumn
            labels={days.map((d) => wk(d * 1440))}
            index={days.indexOf(day)}
            label={`${name}, day`}
            valueText={spoken}
            onChange={(i) => onChange(compose(days[i], h12, mm, half))}
            onSet={onSet}
            flex={1.2}
          />
        ) : null}
        <DrumColumn labels={HOURS12} index={h12 - 1} label={`${name}, hour`} valueText={spoken} onChange={(i) => onChange(compose(day, i + 1, mm, half))} onSet={onSet} />
        <DrumColumn labels={MINUTES60} index={mm} label={`${name}, minute`} valueText={spoken} onChange={(i) => onChange(compose(day, h12, i, half))} onSet={onSet} />
        <DrumColumn labels={HALF} index={half} label={`${name}, AM or PM`} valueText={spoken} onChange={(i) => onChange(compose(day, h12, mm, i))} onSet={onSet} />
      </View>
    </View>
  );
}

const BREAK_H = [0, 1, 2, 3, 4];
const BREAK_M = [0, 15, 30, 45];

/** An off-duty break in hours and quarter hours, as free time is set in onboarding. */
export function BreakWheel({ value, onChange, onSet }: { value: number; onChange: (m: number) => void; onSet: () => void }) {
  const h = Math.min(4, Math.floor(value / 60));
  const m = Math.round((value % 60) / 15) * 15;
  const spoken = `${h} hr ${m} min`;
  return (
    <View style={styles.wheel}>
      <DrumBand />
      <View style={styles.wheels}>
        <DrumColumn labels={BREAK_H.map(String)} index={h} unit="hr" label="Break, hours" valueText={spoken} onChange={(i) => onChange(BREAK_H[i] * 60 + m)} onSet={onSet} />
        <DrumColumn
          labels={BREAK_M.map((n) => String(n).padStart(2, '0'))}
          index={Math.max(0, BREAK_M.indexOf(m))}
          unit="min"
          label="Break, minutes"
          valueText={spoken}
          onChange={(i) => onChange(h * 60 + BREAK_M[i])}
          onSet={onSet}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  dim: { backgroundColor: '#000', zIndex: 47 },
  // The window onto the full-screen layer (web: clipped by clip-path; native: its own edges).
  fullWin: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, zIndex: 48 },
  win: { position: 'absolute', overflow: 'hidden', zIndex: 48 },
  hidden: { position: 'absolute', opacity: 0 },
  inner: { position: 'absolute', left: 0, top: 0 },
  frost: { position: 'absolute', zIndex: 48 },
  shape: { position: 'absolute', left: 0, top: 0, backgroundColor: color.slab, transformOrigin: 'top left', willChange: 'transform' } as object,
  slab: { backgroundColor: color.slab },
  glowBox: { position: 'absolute', zIndex: 48, overflow: 'hidden', borderRadius: CARD_RADIUS },
  restHead: { position: 'absolute', height: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  fullHead: { position: 'absolute', left: CX, right: CX },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 46 },
  delta: { color: color.signal, fontFamily: type.labelSmall.fontFamily },
  body: { position: 'absolute', left: CX, right: CX, bottom: 0 },
  // 6 of room above the first row: its pill sits 3 above the row and the list clipped its top.
  list: { paddingTop: 6, paddingBottom: 16 },
  foot: { position: 'absolute', left: CX, right: CX, bottom: 0 },
  pair: { flexDirection: 'row', justifyContent: 'center' },
  // The add-a-break row: 44 tall (a touch target), its node centred on the rail, 12 to the words
  // as every row's text sits from its node.
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 44, marginTop: -8, marginBottom: 12 },
  addRail: { width: 30, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  addLine: { position: 'absolute', top: -12, bottom: -12, width: RAIL_W },
  addNode: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: color.bg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Right edge on the 20 margin with Done; the pill reaches 12 left into the gap by the text.
  pill: { height: 34, paddingHorizontal: 12, marginLeft: -12, borderRadius: 17, justifyContent: 'center', alignItems: 'center' },
  pillBg: { borderRadius: 17, backgroundColor: color.slab2 },
  pillOn: { backgroundColor: color.ink },
  pillText: { fontVariant: ['tabular-nums'] },
  // A plain time where a pill would be: 3 lower than the pill row, so it sits on the title's line.
  // 12 in from the right, as a pill's text is, so every time ends on one edge.
  plainTime: { fontVariant: ['tabular-nums'], paddingTop: 7, paddingRight: 12 },
  // The wheel's box: it opens from nothing to the wheel's height, tucking 12 under the row above.
  underBox: { overflow: 'hidden' },
  // Where it starts: closed. From there its spring writes it (WheelUnder).
  underStart: { height: 0 },
  underContentStart: { opacity: 0 },
  under: { flexDirection: 'row', gap: 12, height: UNDER_H + UNDER_GAP },
  underRail: { width: 30, alignItems: 'center' },
  underLine: { flex: 1, width: RAIL_W },
  wheel: { height: DRUM_H },
  wheels: { flexDirection: 'row', height: '100%' },
});
