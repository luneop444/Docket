import { AmountCard, RailList, RailRow, TimesHead } from '../../components/Slab';
import { ClaimArt, SettleArt } from '../../components/Thumbs';
import { needsYou, settlementDue, stageWords } from '../../logic/claims';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View, type ViewInstance } from 'react-native';
import { ProfileTrailing, Screen, TopBar } from '../../components/Chrome';
import { DemoDrawer, DemoTab } from '../../components/DemoDrawer';
import { FreeBar } from '../../components/FreeBar';
import { RollText } from '../../components/RollText';
import { Swap } from '../../components/Swap';
import { Timeline } from '../../components/Timeline';
import { Button, Card, Gap, press, T } from '../../components/ui';
import { isDemoState } from '../../logic/demo';
import { heads } from '../../logic/haptics';
import { clock, dur, durShort, money, rateShort } from '../../logic/format';
import { placeOf, watchedStop } from '../../logic/state';
import { dockTimeline, stopCalc, stopTime } from '../../logic/stop';
import { tooLong } from '../../logic/history';
import { useStore } from '../../state/AppStore';
import { useSendClaim } from '../../state/useSendClaim';
import { askLocationOnce, turnOnLocation } from '../../state/askLocation';
import { currentClaimId } from '../../state/currentClaim';
import { useClaims } from '../../state/useClaims';
import { useNow } from '../../state/useNow';
import { color, type } from '../../theme/tokens';
import { NOT_A_STOP, Tappable } from '../../components/Tappable';
import { timesShown } from '../../components/TimesEditor';
import { useReduceMotion } from '../../components/stepMotion';

/** "Sunday, Nov 15": the title is the day, not the app's name. */
const TITLE = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });

/**
 * Home, with no cards: the page is the container. The current stop leads,
 * one big figure answers "what am I owed, or how long until I'm paid", and
 * today's stops follow as plain rows. Saved previous version: branch
 * save/home-v1-black-card.
 */
export default function Today() {
  const { s, a } = useStore();
  // First time here with location never decided: the iPhone's own alert, now, when Docket needs
  // it to notice your next stop. No screen of our own in front of it (askLocation.ts).
  const undecided = s.onboarded && s.location == null;
  const focused = useIsFocused();
  useEffect(() => {
    if (undecided && focused) void askLocationOnce(a);
  }, [undecided, focused, a]);
  const { state } = useLocalSearchParams<{ state?: string }>();
  const linked = isDemoState(state);

  useEffect(() => {
    if (linked) a.demo(state);
    // Apply a linked state once, when the link opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return (
    <Screen
      tabs
      header={
        // One header in every state, the date as the title like Claims and Companies: at the dock
        // it was the wordmark and a small date, so the tab's title changed under you.
        <TopBar title={TITLE} trailing={<>{linked ? null : <DemoTab />}<ProfileTrailing noDate /></>} />
      }
      overlay={linked ? null : <DemoDrawer />}
    >
      {/* Same space under the title as Claims and Companies (Edward, 5 Dec): Today sat 16pt lower. */}
      <Current />
      <Gap h={40} />
      <Stops />
    </Screen>
  );
}

/* ---------- the current stop ---------- */

/**
 * Between stops, today's claims that need you, as the Claims tab's rows (Edward, 6 Dec): the
 * only thing on the page a driver can act on, and claims have a 24 to 48 hour deadline. A
 * today-so-far card went: none of it led to an action, and its money was on Claims already.
 */
function TodaySoFar() {
  const claims = useClaims();
  const now = useNow();
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  const fix = claims.filter((c) => c.day === day.getTime() && needsYou(c));
  // Settlement day: on the phone it's a notification (settlementReminder) and the Claims badge.
  // The web has no notifications, so the badge said "1" with nothing saying why (Edward, 7 Dec).
  const settle = Platform.OS === 'web' ? settlementDue(claims, now) : null;
  if (!fix.length && !settle) return null;
  const owed = settle ? settle.claims.reduce((t, c) => t + c.left, 0) : 0;
  return (
    <View>
      {fix.length || settle ? (
        <>
          <Gap h={40} />
          <T v="bodyStrong">Needs you</T>
          <Gap h={8} />
          <RailList>
            {settle ? (
              <RailRow
                art={<SettleArt />}
                title="Settlement day"
                figure={money(owed)}
                line="Check you were paid"
                lineTone="flag"
                meta={settle.claims.length === 1 ? '1 claim' : `${settle.claims.length} claims`}
                accessibilityHint="Scans your settlement"
                onPress={() => router.push('/settlement?go=scan')}
              />
            ) : null}
            {fix.map((c) => (
              <RailRow
                key={c.id}
                art={<ClaimArt stage={c.stage} />}
                title={c.load.name}
                figure={money(c.left)}
                line={stageWords(c).chip}
                lineTone="flag"
                // Today's, so the time alone.
                meta={clock(c.load.arrive)}
                onPress={() => router.push(`/claim?id=${encodeURIComponent(c.id)}`)}
              />
            ))}
          </RailList>
        </>
      ) : null}
    </View>
  );
}

/**
 * Location finds the stops and nothing needs the load: when the clock starts at arrival, the
 * appointment time isn't needed. (Starting at the appointment, the load is what gives Docket it.)
 */
const watching = (s: { location: string | null; rules: { start: string } }) =>
  s.location === 'always' && s.rules.start !== 'appt';

function Current() {
  const { s } = useStore();
  const phase = s.stop.phase;
  // Between stops, what needs you sits under whichever no-stop state shows.
  if (phase === 'idle')
    return (
      <View>
        <NoStop />
        <TodaySoFar />
      </View>
    );
  if (phase === 'arriving') return <Parked />;
  // Once the arrival sheet is answered, the stop comes in softly instead of cutting in.
  return <Settle>{phase === 'dock' ? <AtTheDock /> : <AtStop />}</Settle>;
}

/** Fades and lifts its content in on mount (Edward, 8 Dec: the stop cut in after the sheet left). */
function Settle({ children }: { children: ReactNode }) {
  const reduce = useReduceMotion();
  const [v] = useState(() => new Animated.Value(reduce ? 1 : 0));
  useEffect(() => {
    if (reduce) return;
    Animated.timing(v, { toValue: 1, duration: 360, easing: Easing.bezier(0.2, 0, 0, 1), useNativeDriver: Platform.OS !== 'web' }).start();
  }, [v, reduce]);
  return (
    <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}

/**
 * Between stops. With a load, the next stop and "I'm here", the real way to start the clock
 * (location does it too when it's on). The demo controls stay in the top bar for showing the
 * prototype (Edward, 25 Nov).
 * Without one, Add today's load below is how Docket learns where you're going.
 */
function NoStop() {
  const { s, a } = useStore();
  const next = watchedStop(s.load);
  if (!next) {
    // Location on: there's nothing to do. Drivers read the old "Add today's load and Docket times
    // your stop" as the way to start, and added a load before every stop instead of letting
    // location do it (Edward, 5 Dec). Say what Docket is doing, and that it's on.
    if (watching(s)) {
      // Two lines, nothing to do (Edward, 5 Dec; each kept only if the page fails without it):
      // the headline is the state, so the page doesn't read as empty or broken; the line under it
      // says what happens next, so a driver waits for it instead of starting a stop by hand.
      // No load number: drivers took it as the way to start, and nothing needs it until the
      // claim goes out. No "I'm at a stop": a pill under "watching" invites tapping it at every
      // stop, the same habit; the question already counts from when you pulled in, and a missed
      // stop is fixed after, like a wrong time. No lime dot: it repeated "watching" and read as a
      // bullet.
      return (
        <View>
          <T v="h2">Watching for your next stop</T>
          <Gap h={6} />
          <T v="bodySmall" c={color.sub}>When you park, Docket asks if you’re loading.</T>
        </View>
      );
    }
    // The other no-stop states, built like the watching one (headline, one line, then the one
    // thing to do as the button), not a bold line, a sentence and a big card competing (Edward,
    // 5 Dec: "what is this screen"). Location never set: turning it on is the ask, and adding a
    // load is the way without it. Manual, or a clock that starts at the appointment: the load is
    // what Docket needs, so it's the button.
    const off = s.location == null;
    const appt = s.location === 'always';
    return (
      <View>
        <T v="h2">{off ? 'Location is off' : 'No stop right now'}</T>
        <Gap h={6} />
        <T v="bodySmall" c={color.sub}>
          {off
            ? 'Turn it on and Docket times your stops by itself.'
            : appt
              ? 'Your clock starts at the appointment, so add the load.'
              : 'Add today’s load, then tap I’m here when you pull in.'}
        </T>
        <Gap h={20} />
        {off ? (
          <>
            <Button label="Turn on location" onPress={() => turnOnLocation(a)} />
            <Button label="Add today’s load instead" variant="text" onPress={() => router.push('/add-load')} />
          </>
        ) : appt ? (
          <Button label="Add today’s load" onPress={() => router.push('/add-load')} />
        ) : (
          <>
            <Button label="Add today’s load" onPress={() => router.push('/add-load')} />
            {/* Location was turned down: the way back is here, not a setting to hunt for. */}
            <Button label="Let Docket notice your stops" variant="text" onPress={() => turnOnLocation(a)} />
          </>
        )}
      </View>
    );
  }
  return (
    <View>
      <T v="bodyTiny" c={color.sub}>Next stop</T>
      <Gap h={4} />
      <T v="h2">{next.name}</T>
      <Gap h={4} />
      <T v="bodySmall" c={color.sub}>
        {`${next.kind}, appointment ${clock(next.at)}`}
        {s.location === 'always' ? '. Docket starts the clock when you pull in.' : ''}
      </T>
      <Gap h={16} />
      <Button label="I’m here" onPress={() => a.arriveNow()} />
      {s.location == null ? (
        <>
          <Gap h={12} />
          <Link label="Let Docket notice your stops" onPress={() => turnOnLocation(a)} />
        </>
      ) : null}
    </View>
  );
}

/** Parked somewhere new; the "Loading here?" question is the sheet over Home. */
function Parked() {
  const { s, ui, a } = useStore();
  // The question can be closed (its X, or dragged down); then it's here to answer.
  const hidden = ui.arrivalHiddenAt === s.stop.arrive;
  return (
    <View>
      <Head name={placeOf(s.load).name} right={`since ${clock(s.stop.arrive ?? s.now)}`} />
      <Gap h={8} />
      <T v="bodySmall" c={color.sub}>
        Parked 30 min. Answer the question to start counting from when you pulled in
      </T>
      {hidden ? (
        <>
          <Gap h={16} />
          <Button label="Loading or unloading here?" onPress={a.showArrival} />
        </>
      ) : null}
    </View>
  );
}

/** The place, and on the right where the stop stands: "since 1:18 PM", or "Left 12:25 AM" once it's over. */
function Head({ name, right }: { name: string; right: string }) {
  return (
    <View style={styles.head}>
      <T v="bodyStrong" style={styles.flex}>
        {name}
      </T>
      <T v="bodySmall" c={color.sub}>
        {right}
      </T>
    </View>
  );
}

/**
 * At the dock (Figma 08 free time, 09 detention), centered: the place and load, the big figure
 * (the wait in free time, the money owed in detention), the second fact under it, then the
 * timeline of the stop.
 */
function AtTheDock() {
  const { s, ui, a } = useStore();
  const st = s.stop;
  const c = stopCalc(st, s.now, s.rules);
  const place = placeOf(s.load);
  const inDetention = s.now >= c.freeEnd;
  // Free time running out while you watch is the one moment worth a warning tap.
  const wasDetention = useRef(inDetention);
  useEffect(() => {
    if (inDetention && !wasDetention.current) {
      heads();
      if (Platform.OS === 'web') a.detentionStarted();
    }
    wasDetention.current = inDetention;
  }, [inDetention, a]);
  const beforeClock = s.now < c.start;
  const fromAppt = s.rules.start === 'appt';
  const waited = s.now - (st.arrive ?? s.now);
  // Times carry the day once a stop runs past midnight.
  const at = stopTime(st, s.now);
  // In free time the second fact is when the money starts: the clock, or detention itself.
  const secondLabel = beforeClock ? `Clock starts at your ${fromAppt ? 'appointment' : 'arrival'}` : 'Detention starts';
  const secondAt = beforeClock ? c.start : c.freeEnd;
  const card = useRef<ViewInstance>(null);
  const openTimes = () => card.current?.measureInWindow((x: number, y: number, w: number, h: number) => a.openTimes({ x, y, w, h }));
  // While Your times is open, the card hands over to its copy there in the first frame: a
  // cross-fade dimmed the rows for a few frames on the phone (Edward's recording, 3 Dec).
  const handOff = timesShown.interpolate({ inputRange: [0, 0.001], outputRange: [1, 0], extrapolate: 'clamp' });
  const events = dockTimeline(st, s.now, s.rules).map(({ canCheckIn, ...e }) =>
    canCheckIn ? { ...e, action: { label: 'I checked in', onPress: a.checkIn } } : e,
  );

  return (
    <View>
      {/* Centered, three levels: the figure of the moment, the second fact, small grey labels.
          The place is one line with its load (asked for at the gate). Nothing the timeline
          below already says (arrived, free time ends) is repeated here. */}
      <View style={styles.centre}>
        <T v="bodyStrong" style={styles.centreText} numberOfLines={1}>
          {place.name}
        </T>
        {place.load ? (
          <T v="bodySmall" c={color.sub}>
            {`Load ${place.load}`}
          </T>
        ) : null}
      </View>
      <Gap h={40} />
      <View
        accessible
        accessibilityRole="timer"
        accessibilityLabel={
          inDetention
            ? `Detention since ${at(c.freeEnd)} at ${rateShort(s.rules.rate)}: ${money(c.owed)} so far. Waited ${dur(waited)}.`
            : `Waited ${dur(waited)}. ${secondLabel} ${at(secondAt)}.`
        }
      >
        {/* The figure answers the question of the moment: in free time how long you've waited,
            in detention what you're owed (since when, and at what rate, so the math checks out
            against the wait under it). The switch moves (Swap), so it's seen, not just swapped. */}
        <Swap
          k={inDetention ? 'paid' : 'free'}
          render={(ph) => (
            <View style={styles.centre}>
              <T v="bodySmall" c={color.sub}>
                {ph === 'paid' ? `Detention since ${at(c.freeEnd)} · ${rateShort(s.rules.rate)}` : 'Waited'}
              </T>
              <Gap h={6} />
              {ph === 'paid' ? (
                <RollText text={money(c.owed)} style={[type.displayTimer, styles.tabular, { color: color.ink }]} />
              ) : (
                <WaitFigure min={waited} />
              )}
              {/* 24: the big figure's tall line already adds about 8 below its digits. */}
              <Gap h={24} />
              <T v="bodySmall" c={color.sub}>
                {ph === 'paid' ? 'Waited' : secondLabel}
              </T>
              <Gap h={6} />
              {/* 24pt, the place names' size (Edward, 5 Dec): at 32 it competed with the big figure
                  (2.6x); at 20 it fell under a quick glance from a mount (about 13 arcmin at 60cm).
                  24 is 3.5x under the figure and about 15 arcmin. */}
              <Text style={[type.h2, styles.tabular, { color: color.ink }]}>{ph === 'paid' ? dur(waited) : at(secondAt)}</Text>
            </View>
          )}
        />
      </View>
      {/* 40 from the figures to the card, as from the place to the figures (Edward, 3 Dec: it was
          80, twice any other gap, and the figures floated off the card). */}
      <Gap h={40} />
      {/* The card is the way to fix a time (Edward, 3 Dec): tap it and it grows into Your times,
          where each time you can change is a pill. It replaced "Something wrong? Fix it" here. */}
      <Animated.View ref={card} collapsable={false} style={ui.times ? { opacity: handOff } : null}>
        {/* The card is a tap target for the finger; to assistive tech its Edit pill is the button,
            as "I checked in" sits inside it (WCAG 4.1.2: no button inside a button). */}
        <Tappable accessible={false} focusable={false} {...NOT_A_STOP} onPress={openTimes} highlight="none" give={0.985}>
          <Timeline
            events={events}
            glow
            head={<TimesHead onEdit={openTimes} />}
          />
        </Tappable>
      </Animated.View>
      <Gap h={16} />
      {st.live ? <Button label="I left" onPress={() => a.leave()} /> : null}
    </View>
  );
}

/** The card's own line: what it is, and that it opens (the whole card is the button). */
/**
 * "16h 54m" on one line: digits at Display/Timer, the units at Number/M, so the digits are
 * what's read and the units only label them (Figma 09 · clarity pass).
 */
function WaitFigure({ min }: { min: number }) {
  const m = Math.max(0, Math.floor(min));
  const h = Math.floor(m / 60);
  const mm = h ? String(m % 60).padStart(2, '0') : String(m);
  const digits = [type.displayTimer, styles.tabular, { color: color.ink }];
  // A row of rolling digits and their units, sat on one baseline: the clock rolls as it counts.
  return (
    <View style={styles.figureRow} accessible accessibilityLabel={dur(m)}>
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

/** At the dock, or just left: one figure, what it means, the bar, and the one fix. */
function AtStop() {
  const { s, a } = useStore();
  const st = s.stop;
  const c = stopCalc(st, s.now, s.rules);
  const done = st.phase === 'left' || st.phase === 'logged';
  const paid = s.now >= c.freeEnd;
  const early = s.now < c.start;
  const rate = rateShort(s.rules.rate);
  // Times carry the day once a stop runs past midnight ("Mon 1:18 PM"), as at the dock.
  const at = stopTime(st, s.now);

  const label = paid ? 'Detention owed' : early ? 'Until free time starts' : 'Free time left';
  const figure = paid ? money(c.owed) : early ? dur(c.start - s.now) : dur(c.freeEnd - s.now);
  const line = paid
    ? c.paidMin > 0
      ? `${dur(c.paidMin)} past free time, at ${rate}`
      : 'Done inside free time, so nothing is owed'
    : `Detention starts at ${clock(c.freeEnd)}, ${rate}`;

  const checkIn = st.phase === 'dock' && dockTimeline(st, s.now, s.rules).some((e) => e.canCheckIn);

  // One spoken summary for the figure (from main's v2 accessibility pass), so VoiceOver
  // reads "Detention owed. $43.67. 2h 11m past free time, at $20/hr" in one go.
  const spoken = [label, figure, line].filter(Boolean).join('. ');

  if (done) return <Finished />;

  return (
    <View>
      <Head name={placeOf(s.load).name} right={`since ${at(st.arrive ?? s.now)}`} />
      <Gap h={12} />
      <View accessible accessibilityRole="timer" accessibilityLabel={spoken}>
        <T v="bodySmall" c={color.sub}>
          {label}
        </T>
        <Gap h={8} />
        <View style={styles.optical}>
          <RollText text={figure} style={[type.displayTimer, styles.tabular, { color: color.ink }]} />
        </View>
        <Gap h={8} />
        {/* Proportional digits in a sentence: tabular ones set "11h" as "1 1h". The ticking figure
            above keeps tabular digits so it doesn't wobble. */}
        <T v="bodySmall" c={color.sub}>
          {line}
        </T>
      </View>
      <Gap h={24} />
      <FreeBar d={{ arrive: st.arrive ?? s.now, start: c.start, freeEnd: c.freeEnd, now: s.now }} time={at} />
      <Gap h={24} />
      {st.live && st.phase === 'dock' ? (
        <>
          <Button label="I left" onPress={() => a.leave()} />
          <Gap h={16} />
        </>
      ) : null}
      <View style={styles.links}>
        <Link label={FIX_LABEL} onPress={a.openFix} />
        {checkIn ? <Link label="I checked in" onPress={a.checkIn} /> : null}
      </View>
    </View>
  );
}

/**
 * A stop you've left. One strong line for the place, one for when, the amount, then what it's
 * made of (Edward, 1 Dec: the running-clock layout read crowded once over, seven small grey
 * lines at one size, and the same time twice).
 */
function Finished() {
  const { s, a } = useStore();
  const st = s.stop;
  const c = stopCalc(st, s.now, s.rules);
  const at = stopTime(st, s.now);
  const arrive = st.arrive ?? s.now;
  const leave = st.leave ?? s.now;
  const id = currentClaimId(s);
  const claim = useClaims().find((x) => x.id === id);
  const { send: sendClaim, later: sendLater } = useSendClaim(claim);
  const freeUsed = Math.max(0, Math.min(leave, c.freeEnd) - c.start);
  const freeAll = Math.max(0, c.freeEnd - c.start);
  // Done inside free time: nothing to claim, so nothing to prove. No BOL, no claim, no summary
  // page; Done saves it and Today goes back to watching (Edward, 5 Dec: it asked for the BOL on a
  // $0.00 stop, then Done left the stop on screen).
  const nothing = c.owed <= 0;

  // Over a day at the dock almost always means "I left" wasn't tapped. Its money would be an
  // impossible figure, so it isn't a claim until the leave time is fixed (as on Claims). It said
  // "$1,426.33 Detention owed" with nothing to do next (Edward, 3 Dec): the fix is the next step.
  if (tooLong({ arrive, leave })) {
    return (
      <View>
        <T v="h2">{placeOf(s.load).name}</T>
        <Gap h={4} />
        <T v="bodySmall" c={color.sub}>{`${at(arrive)} – ${at(leave)}`}</T>
        <Gap h={28} />
        <Card flagged>
          <T v="bodyStrong">{`${dur(leave - arrive)} at the dock`}</T>
          <Gap h={4} />
          <T v="bodySmall">Did you forget to tap “I left”? It isn’t a claim until you fix it.</T>
        </Card>
        <Gap h={28} />
        <Button label="Fix when you left" onPress={a.openFix} />
      </View>
    );
  }

  return (
    <View>
      <T v="h2">{placeOf(s.load).name}</T>
      <Gap h={4} />
      <T v="bodySmall" c={color.sub}>{`${at(arrive)} – ${at(leave)}`}</T>
      <Gap h={20} />
      {/* The amount card, as on the summary and the claim. No line on how it was worked out: the
          times card under it is that breakdown. */}
      <AmountCard label={c.owed > 0 ? 'Detention owed' : 'Done inside free time'} amount={money(c.owed)} lit={c.owed > 0} />
      <Gap h={12} />
      {/* What the amount is made of, as a breakdown: once you've left the only question is why
          it's that much, and three labelled numbers answer it better than a bar (Edward, 1 Dec). */}
      {/* The card is your times, so editing them is on it: the same "Your times · Edit" head the card
          has at the dock, and the whole card opens Fix a time (Edward, 5 Dec: "Fix a time" as a
          grey pill beside "Skip" read as a pair, though one fixes times and one skips a step). */}
      {/* The card stays a tap target for the finger, but isn't a button to assistive tech: its Edit
          pill is (WCAG 4.1.2: no button inside a button; 2.5.3: "Edit" in the name). */}
      <Tappable accessible={false} focusable={false} {...NOT_A_STOP} onPress={a.openFix} highlight="none" give={0.985}>
        <Card>
          <TimesHead onEdit={a.openFix} />
          <Line k="At the dock" v={dur(leave - arrive)} />
          <View style={styles.divider} />
          {/* "Free time 38m" read as the allowance being 38m: say what was used of how much. */}
          <Line k="Free time" v={freeUsed < freeAll ? `${durShort(freeUsed)} of ${durShort(freeAll)}` : durShort(freeAll)} />
          <View style={styles.divider} />
          <Line k={`Detention at ${rateShort(s.rules.rate)}`} v={dur(c.paidMin)} strong last />
        </Card>
      </Tappable>
      <Gap h={28} />
      {st.phase === 'left' && nothing ? (
        <>
          <Button label="Done" onPress={a.finishStop} />
        </>
      ) : st.phase === 'left' ? (
        <>
          {/* Straight to the camera: this button is the ask, so the BOL page's own "Scan the
              BOL" was asking twice (Edward, 2 Dec). Its why and its skip come here instead. */}
          {/* No line explaining it (Edward, 3 Dec): drivers know a signed BOL carries the
              facility's in and out times, and the check shows itself once it's snapped. */}
          {/* "Add", not "Snap": the scanner it opens also takes a photo or PDF you already have (its
              File pill), and "signed" told a driver whose receiver refused to sign that their BOL,
              with times they wrote themselves, didn't count (Edward, 5 Dec). */}
          <Button label="Add your BOL" onPress={() => router.push('/bol?go=1')} />
        </>
      ) : claim?.stage === 'unsent' ? (
        <>
          <Button label="Send claim to dispatch" onPress={sendClaim} />
          {/* Not now is a choice, said as one (Edward, 5 Dec). The claim waits in Claims, and a
              reminder comes before the usual 24 to 48 hour deadline, so that line goes. */}
          <Button label="Send later" variant="text" onPress={sendLater} />
        </>
      ) : claim ? (
        <Button label="See the claim" variant="quiet" onPress={() => router.push(`/claim?id=${encodeURIComponent(claim.id)}`)} />
      ) : null}
      {st.phase === 'left' && nothing ? null : st.phase === 'left' ? (
        // The way past the ask, under it as a text button (Edward, 5 Dec).
        <Button
          label="Skip the BOL"
          variant="text"
          onPress={() => {
            a.logStop(false);
            router.push('/summary');
          }}
        />
      ) : null}
      {/* No separate Fix a time anywhere here: the card's Edit is it, as at the dock. */}
    </View>
  );
}

/** One row of the breakdown: what, and how long. */
function Line({ k, v, strong, last }: { k: string; v: string; strong?: boolean; last?: boolean }) {
  // The last row drops its padding below: with the card's own 20 it left 35 under the last row
  // against 20 over the Edit pill (measured at 393pt, Edward 5 Dec). Now 20 and 22.
  return (
    <View style={[styles.line, last && styles.lineLast]}>
      <T v="body" c={strong ? color.ink : color.sub} style={styles.flex}>{k}</T>
      {/* Rolls when a fixed time changes it, as the amount above does (Edward, 6 Dec). */}
      <RollText text={v} style={[type[strong ? 'bodyStrong' : 'body'], { color: color.ink }]} />
    </View>
  );
}

/**
 * The way out if Docket gets a stop wrong (testing feedback: "give users a way out"). It opens
 * Fix a time, which also cancels a stop that isn't real. No pause: the clock records the real
 * wait, which is what a claim is checked against, and an off-duty break is already a time to fix.
 */
const FIX_LABEL = 'Something wrong? Fix it';

function Link({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Tappable highlight="fade" accessibilityRole="button" onPress={onPress} hitSlop={12} give={1} style={press.hit}>
      <T v="bodySmall" c={color.sub} style={styles.link}>
        {label}
      </T>
    </Tappable>
  );
}

/* ---------- today's stops ---------- */

function Stops() {
  const { s } = useStore();
  const stops = s.load?.stops ?? [];
  const current = watchedStop(s.load);

  if (!stops.length) {
    // With location doing the timing, no load card: it read as the way to start a stop.
    // No stops: the state above carries the ask (or none, when location is watching).
    return null;
  }

  const currentIndex = current ? stops.indexOf(current) : -1;
  // The stop at the top of the page (the one you're at, or the next one when you're between stops)
  // is the hero, so it isn't a row here; the list is for where you go after it. With nothing after
  // it, there's no list: it only repeated the hero ("Harbor Foods DC, Drop, Now") under a finished
  // pickup (Edward, 5 Dec: "what does this stuff mean?").
  if (currentIndex < 0 || currentIndex === stops.length - 1) return null;
  const rows = stops
    .map((stop, i) => ({ stop, i }))
    .filter(({ i }) => i !== currentIndex)
    .map(({ stop, i }) =>
      i < currentIndex
        ? { stop, sub: `${stop.kind}, done`, right: '', quiet: true }
        : { stop, sub: `${stop.kind}, appointment ${clock(stop.at)}`, right: i === currentIndex + 1 ? 'Next' : '', quiet: false },
    );

  return (
    <View>
      <T v="bodyStrong" accessibilityRole="header" aria-level={2}>Today’s stops</T>
      <Gap h={4} />
      {rows.map((r, n) => (
        <Fragment key={`${r.stop.name}-${n}`}>
          {n > 0 ? <View style={styles.divider} /> : null}
          <View style={styles.row}>
            <View style={styles.flex}>
              <T v="body" c={r.quiet ? color.sub : color.ink}>
                {r.stop.name}
              </T>
              <T v="bodySmall" c={color.sub}>
                {r.sub}
              </T>
            </View>
            {r.right ? <T v="body">{r.right}</T> : null}
          </View>
        </Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
  figureRow: { flexDirection: 'row', alignItems: 'baseline' },
  // At 84px the first glyph's built-in left space shows: pull it back to the text edge.
  optical: { marginLeft: -5 },
  centre: { alignItems: 'center' },
  centreText: { textAlign: 'center' },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  bar: { height: 8, borderRadius: 4, backgroundColor: color.raise2, flexDirection: 'row', overflow: 'hidden' },
  links: { flexDirection: 'row', gap: 24 },
  // Secondary actions: quieter than the figure and the section title, underlined so they read as tappable.
  link: { textDecorationLine: 'underline' },
  // 32 tall and 8 above the first event: TimesEditor starts its rows from the same place.
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16 },
  // Every divider in the app: 1pt in the line colour (a hairline is ⅓pt on an iPhone, so the
  // two widths looked different on the phone; Edward, 3 Dec).
  divider: { height: 1, backgroundColor: color.line },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingVertical: 14 },
  lineLast: { paddingBottom: 0 },
  // Number/M: the h and m after the digits.
  unit: { ...type.numberM, color: color.ink },
});
