import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, BackHandler, Easing, Platform, ScrollView, StyleSheet, Text, View, type ViewInstance } from 'react-native';
import { done as doneTap, tick } from '../logic/haptics';
import { dur, money, rateShort } from '../logic/format';
import { applyFix, dockTimeline, orderDraft, stopCalc, stopTime, weekdayOf, type FixDraft, type Stop } from '../logic/stop';
import { useStore } from '../state/AppStore';
import { color, type } from '../theme/tokens';
import { DRUM_H, DrumBand, DrumColumn } from './Drum';
import { EdgeLight } from './EdgeLight';
import { LiquidPane } from './LiquidPane';
import { useInsets } from './Chrome';
import { useReduceMotion } from './stepMotion';
import { Tappable } from './Tappable';
import { TimelineEventRow } from './Timeline';
import { Button, Gap } from './ui';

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
// The foot: its note (18), 12, the buttons (46), 8 under them, and 16 of air above it all.
const FOOT_H = 8 + 46 + 12 + 18 + 16;

export function TimesEditor({ from }: { from: Rect }) {
  const { s, a } = useStore();
  const st = s.stop;
  const reduce = useReduceMotion();
  const { top, footerBottom } = useInsets();
  const [draft, setDraft] = useState<FixDraft>(() => ({ arrive: st.arrive ?? s.now, leave: st.leave, brk: st.brk || 0, checkin: st.checkin }));
  const [open, setOpen] = useState<Open>(null);
  const [sure, setSure] = useState(false);
  // Up and still: only then is the glass built, so its work never lands mid-motion.
  const [up, setUp] = useState(false);
  const p = timesShown;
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
        AccessibilityInfo.announceForAccessibility('Your times. Tap a time to change it.');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [box != null]);

  const close = (save: boolean) => {
    if (save) a.saveTimes(draft);
    else tick();
    setOpen(null);
    grow(0, a.closeTimes);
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
  const said = (m: number | null | undefined) => (m == null ? '' : `Location said ${at(m)}`);
  const origArrive = st.edited?.arrive ?? st.arrive;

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
  events.forEach((e, i) => {
    const key = e.title;
    if (e.icon === 'pin') {
      const moved = draft.arrive !== st.arrive;
      rows.push(
        <View key={key}>
          <TimelineEventRow {...e} detail={moved ? said(origArrive) : e.detail} trailing={pill('arrive', at(draft.arrive), 'Arrived')} />
          {open === 'arrive' ? (
            <WheelUnder segment={e.segment}>
              <TimeWheel
                value={draft.arrive}
                now={now}
                stop={live}
                name="Arrived"
                onChange={(m) => set({ ...draft, arrive: m }, 'arrive')}
                onSet={() => setOpen(null)}
              />
            </WheelUnder>
          ) : null}
        </View>,
      );
    } else if (e.icon === 'check' && draft.checkin != null) {
      rows.push(
        <View key={key}>
          <TimelineEventRow {...e} trailing={pill('checkin', at(draft.checkin), 'Checked in')} />
          {open === 'checkin' ? (
            <WheelUnder segment={e.segment}>
              <TimeWheel
                value={draft.checkin}
                now={now}
                stop={live}
                name="Checked in"
                onChange={(m) => set({ ...draft, checkin: m }, 'checkin')}
                onSet={() => setOpen(null)}
              />
            </WheelUnder>
          ) : null}
        </View>,
      );
    } else if (e.icon === 'hourglass') {
      const moved = Math.round(c.freeEnd) !== Math.round(was.freeEnd);
      rows.push(<TimelineEventRow key={key} {...e} detail={fromAppt ? e.detail : 'Moves with arrival'} moved={moved} />);
    } else {
      // Not checked in yet: no "I checked in" button in here, that stays on Today.
      rows.push(<TimelineEventRow key={key} {...e} action={undefined} />);
    }
    // An off-duty break, once there is one, sits after the last thing that happened.
    if (draft.brk > 0 && i === events.length - 2) {
      rows.push(
        <View key="brk">
          <TimelineEventRow
            title="Off-duty break"
            detail={s.rules.breaksCount ? 'Still counts toward your wait' : 'Taken off your wait'}
            state="done"
            segment="upcoming"
            icon="clock"
            trailing={pill('brk', dur(draft.brk), 'Off-duty break')}
          />
          {open === 'brk' ? (
            <WheelUnder segment="upcoming">
              <BreakWheel value={draft.brk} onChange={(m) => setDraft({ ...draft, brk: m })} onSet={() => setOpen(null)} />
            </WheelUnder>
          ) : null}
        </View>,
      );
    }
  });

  // The layer is the whole screen from the first frame; only a window onto it opens, from the
  // card's rect to the screen's edges (Edward, 3 Dec: growing its real size re-laid out every row
  // each frame, and stuttered). On the web the window is a clip-path set straight on the element;
  // elsewhere an outer view moves its edges while the inside holds still. Nothing inside reflows.
  const g = box;
  const W = g?.W ?? 0, H = g?.H ?? 0, R = g?.rect ?? { x: 0, y: 0, w: 0, h: 0 };
  const fullTop = top + 8 + 46 + 6 + 22 + 18;
  // The rows ride from where they sat in the card to under the title: a transform, not a layout.
  const rowsY = p.interpolate({ inputRange: [0, 1], outputRange: [R.y + REST_TOP - fullTop, 0] });
  // The rows' column widens from the card's to the screen's: only these few rows re-lay out.
  const rowsL = p.interpolate({ inputRange: [0, 1], outputRange: [R.x + 20, 20] });
  const rowsR = p.interpolate({ inputRange: [0, 1], outputRange: [W - R.x - R.w + 20, 20] });
  const restHead = p.interpolate({ inputRange: [0, 0.25], outputRange: [1, 0], extrapolate: 'clamp' });
  // The card's own rows show through at first; these take over as they move off.
  const rowsIn = p.interpolate({ inputRange: [0, 0.04], outputRange: [0.6, 1], extrapolate: 'clamp' });
  const glass = p.interpolate({ inputRange: [0.1, 0.6], outputRange: [0, 1], extrapolate: 'clamp' });
  // Its own flat card for the first moments, while the real one under it fades out; then glass.
  const slab = p.interpolate({ inputRange: [0, 0.1, 0.6], outputRange: [1, 1, 0], extrapolate: 'clamp' });
  const fullHead = p.interpolate({ inputRange: [0.45, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  const late = p.interpolate({ inputRange: [0.6, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  const win = useRef<ViewInstance>(null);
  const frostWin = useRef<ViewInstance>(null);
  const clipAt = (v: number) => {
    const k = 1 - v;
    return `inset(${R.y * k}px ${(W - R.x - R.w) * k}px ${(H - R.y - R.h) * k}px ${R.x * k}px round ${CARD_RADIUS * k}px)`;
  };
  useLayoutEffect(() => {
    if (!web || !g) return;
    const box = win.current as unknown as HTMLElement | null;
    if (!box) return;
    // The frost's own layers take the window and the fade: on a parent they'd stop its blur.
    const frost = Array.from((frostWin.current as unknown as HTMLElement | null)?.querySelectorAll<HTMLElement>('[data-frost]') ?? []);
    const clip = (v: number) => {
      const c = clipAt(v);
      box.style.clipPath = c;
      const o = String(Math.min(1, Math.max(0, (v - 0.1) / 0.5)));
      for (const el of frost) {
        el.style.clipPath = c;
        el.style.opacity = o;
      }
    };
    clip((p as unknown as { _value: number })._value ?? 0);
    const id = p.addListener(({ value }) => clip(value));
    return () => p.removeListener(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g != null]);
  const nativeWin = !web && g
    ? {
        left: p.interpolate({ inputRange: [0, 1], outputRange: [R.x, 0] }),
        top: p.interpolate({ inputRange: [0, 1], outputRange: [R.y, 0] }),
        width: p.interpolate({ inputRange: [0, 1], outputRange: [R.w, W] }),
        height: p.interpolate({ inputRange: [0, 1], outputRange: [R.h, H] }),
        borderRadius: p.interpolate({ inputRange: [0, 1], outputRange: [CARD_RADIUS, 0] }),
      }
    : null;
  const nativeInner = !web && g
    ? {
        left: p.interpolate({ inputRange: [0, 1], outputRange: [-R.x, 0] }),
        top: p.interpolate({ inputRange: [0, 1], outputRange: [-R.y, 0] }),
      }
    : null;

  return (
    <View
      ref={root}
      style={StyleSheet.absoluteFill}
      onLayout={(e) => (box ? null : measure(e.nativeEvent.layout.width, e.nativeEvent.layout.height))}
      accessibilityViewIsModal
    >
      {/* The page behind goes dark as the card grows over it. */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.dim, { opacity: p.interpolate({ inputRange: [0, 1], outputRange: [0, 0.3] }) }]} />
      {/* Web: the frosted glass sits beside the window, clipped by the same window itself, since a
          blur can't see past a clipping ancestor. */}
      {web ? (
        <Animated.View ref={frostWin} pointerEvents="none" style={g ? styles.fullWin : styles.hidden}>
          <LiquidPane build={up} />
        </Animated.View>
      ) : null}
      <Animated.View ref={win} style={[g ? (web ? styles.fullWin : [styles.win, nativeWin]) : styles.hidden]}>
        <Animated.View style={[styles.inner, { width: W || '100%', height: H || '100%' }, nativeInner]}>
        {/* At first the window shows the card itself under it, flat; the glass fades in as it
            grows, so it's flat in the page and glass once it floats (Edward, 3 Dec). */}
        {web ? null : (
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: glass }]}>
            <LiquidPane build={up} />
          </Animated.View>
        )}
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: glass }]}>
          <EdgeLight at={0.82} to={1} />
        </Animated.View>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.slab, { opacity: slab }]} />

        {/* The card's own line, where the card had it, fading as it grows. */}
        <Animated.View pointerEvents="none" style={[styles.restHead, { top: R.y + 20, left: R.x + 20, width: Math.max(0, R.w - 40), opacity: restHead }]}>
          <Text style={[type.labelSmall, { color: color.sub }]}>Your times</Text>
          <View style={styles.editPill}>
            <Text style={[type.labelSmall, { color: color.ink }]}>Edit</Text>
          </View>
        </Animated.View>

        {/* Full screen: the title, Done, and what your change does. */}
        <Animated.View style={[styles.fullHead, { top: top + 8, opacity: fullHead }]} pointerEvents={box ? 'box-none' : 'none'}>
          <View style={styles.titleRow}>
            <Text style={[type.h2, { color: color.ink }]} accessibilityRole="header">
              Your times
            </Text>
            <Button label="Done" small style={styles.done} onPress={() => close(true)} />
          </View>
          <Gap h={6} />
          <Text style={[type.bodySmall, { color: color.sub }]} accessibilityLiveRegion="polite">
            {status}
            {delta ? <Text style={[styles.delta, { color: better ? color.signal : color.flag }]}>{` · ${delta}`}</Text> : null}
          </Text>
        </Animated.View>

        <Animated.View style={[styles.body, { top: fullTop - 6, bottom: footerBottom + FOOT_H, left: rowsL, right: rowsR, opacity: rowsIn, transform: [{ translateY: rowsY }] }]}>
          <ScrollView
            style={[styles.flex, Platform.OS === 'web' ? ({ overflowX: 'hidden' } as object) : null]}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
          >
            {rows}
          </ScrollView>
        </Animated.View>

        {/* The other fixes the old sheet held: a break, or a stop that isn't one. */}
        <Animated.View style={[styles.foot, { paddingBottom: footerBottom + 8, opacity: late }]} pointerEvents={box ? 'box-none' : 'none'}>
          <Text style={[type.bodyTiny, { color: color.sub }]}>Your location’s times stay on record with any change.</Text>
          <Gap h={12} />
          <View style={styles.pair}>
            {draft.brk > 0 ? null : (
              <Button
                label="Add a break"
                variant="quiet"
                small
                style={styles.flex}
                onPress={() => {
                  setSure(false);
                  setDraft({ ...draft, brk: 30 });
                  setOpen('brk');
                }}
              />
            )}
            <Button
              label={sure ? 'Tap again to cancel' : 'Not a stop'}
              variant="quiet"
              small
              style={styles.flex}
              labelColor={color.flagInk}
              onPress={() => {
                if (!sure) {
                  tick();
                  return setSure(true);
                }
                doneTap();
                setOpen(null);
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
    </View>
  );
}

/** A time you can change: a grey pill, white while its wheel is open. Fades in as the card grows. */
function TimePill({ text, on, shown, label, onPress }: { text: string; on: boolean; shown: Animated.Value; label: string; onPress: () => void }) {
  return (
    <Tappable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={on ? 'Closes the wheel' : 'Opens a wheel to change it'} onPress={onPress} hitSlop={6} style={styles.pill}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.pillBg, on && styles.pillOn, { opacity: shown }]} />
      <Text style={[type.body, styles.pillText, { color: on ? color.bg : color.ink }]}>{text}</Text>
    </Tappable>
  );
}

/** The wheel sits under its row, the rail carrying on beside it so the timeline isn't cut. */
function WheelUnder({ segment, children }: { segment: 'past' | 'upcoming' | 'none'; children: ReactNode }) {
  return (
    <View style={styles.under}>
      <View style={styles.underRail}>{segment === 'none' ? null : <View style={[styles.underLine, { backgroundColor: segment === 'past' ? color.ink : color.line }]} />}</View>
      <View style={styles.flex}>{children}</View>
    </View>
  );
}

const HOURS12 = Array.from({ length: 12 }, (_, i) => String(i + 1));
const MINUTES60 = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
const HALF = ['AM', 'PM'];

/**
 * A time of day as hour, minute and AM/PM drums, with a day drum first when the stop runs past
 * midnight. Minutes are counted from the stop's own midnight, so the next day is 24 × 60 on.
 */
function TimeWheel({ value, now, stop, name, onChange, onSet }: { value: number; now: number; stop: Stop; name: string; onChange: (m: number) => void; onSet: () => void }) {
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
function BreakWheel({ value, onChange, onSet }: { value: number; onChange: (m: number) => void; onSet: () => void }) {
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
  slab: { backgroundColor: color.slab },
  restHead: { position: 'absolute', height: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  editPill: { height: 32, paddingHorizontal: 14, borderRadius: 16, backgroundColor: color.slab2, justifyContent: 'center' },
  fullHead: { position: 'absolute', left: 20, right: 20 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 46 },
  done: { width: 'auto', paddingHorizontal: 24, alignSelf: 'center' },
  delta: { color: color.signal, fontFamily: type.labelSmall.fontFamily },
  body: { position: 'absolute', bottom: 0 },
  // 6 of room above the first row: its pill sits 3 above the row and the list clipped its top.
  list: { paddingTop: 6, paddingBottom: 16 },
  foot: { position: 'absolute', left: 20, right: 20, bottom: 0 },
  pair: { flexDirection: 'row', gap: 8 },
  // Right edge on the 20 margin with Done; the pill reaches 12 left into the gap by the text.
  pill: { height: 34, paddingHorizontal: 12, marginLeft: -12, borderRadius: 17, justifyContent: 'center', alignItems: 'center' },
  pillBg: { borderRadius: 17, backgroundColor: color.slab2 },
  pillOn: { backgroundColor: color.ink },
  pillText: { fontVariant: ['tabular-nums'] },
  under: { flexDirection: 'row', gap: 12, marginTop: -12, marginBottom: 8 },
  underRail: { width: 30, alignItems: 'center' },
  underLine: { flex: 1, width: 3 },
  wheel: { height: DRUM_H },
  wheels: { flexDirection: 'row', height: '100%' },
});
