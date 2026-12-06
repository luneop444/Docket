import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { PageHead, Screen } from '../../components/Chrome';
import { AmountCard, RailList, RailRow } from '../../components/Slab';
import { ClaimArt } from '../../components/Thumbs';
import { Card, Gap, T } from '../../components/ui';
import { Tappable } from '../../components/Tappable';
import { CameraIcon } from '../../components/Icons';
import { isOpen, needsYou, stageWords, type Claim } from '../../logic/claims';
import { clock, dur, money } from '../../logic/format';
import { tooLong } from '../../logic/history';
import { loadNo } from '../../logic/sampleData';
import { useStore } from '../../state/AppStore';
import { useClaims } from '../../state/useClaims';
import { useFresh } from '../../state/freshClaim';
import { useReduceMotion } from '../../components/stepMotion';
import { useNow } from '../../state/useNow';
import { color } from '../../theme/tokens';

/**
 * Claims: every load you're owed detention for, and where each one stands, from the claim
 * sent at the dock until it's paid. Today asks for the weekly settlement check when one is
 * due; here it's always one tap away, with the total it checks against.
 */
export default function Claims() {
  const { s } = useStore();
  const claims = useClaims();
  const now = useNow();
  const open = claims.filter(isOpen);
  const paid = claims.filter((c) => !isOpen(c));
  const owed = open.reduce((t, c) => t + c.left, 0);
  // Your move: send it, or follow up on a short pay. The rest is waiting on payroll.
  const mine = open.filter(needsYou);
  // Newest send first, so a claim just sent is at the top of its group.
  const lastSent = (c: Claim) => Math.max(0, ...c.events.filter((e) => e.k === 'sent').map((e) => e.at));
  const waiting = open.filter((c) => !needsYou(c)).sort((x, y) => lastSent(y) - lastSent(x));
  // Just sent for the first time: scroll its group to the top and light the row (Edward, 2 Dec).
  const fresh = useFresh();
  const scroll = useRef<ScrollViewInstance | null>(null);
  const [waitingY, setWaitingY] = useState<number | null>(null);
  useEffect(() => {
    if (fresh && waitingY != null && waiting.some((c) => c.id === fresh)) scroll.current?.scrollTo({ y: Math.max(0, waitingY - 8), animated: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fresh, waitingY]);
  // Stops that ran past a day, held out of claims until the driver fixes when they left.
  // Even one with claim history: its total would be an impossible figure (a 104h stop read as
  // $5,651.25 owed, Edward, 1 Dec). Its steps stay saved and come back once it's fixed.
  const toFix = s.history.filter((h) => tooLong(h));
  // Claims sharing a place, a day and a load number with another: only the time tells them apart.
  const same = (c: Claim, d: Claim) => d.id !== c.id && d.load.name === c.load.name && d.day === c.day && loadNo(d.load) === loadNo(c.load);
  const twins = new Set(claims.filter((c) => claims.some((d) => same(c, d))).map((c) => c.id));
  const oldest = open.length ? Math.max(...open.map((c) => Math.floor((now - c.day) / 864e5))) : 0;

  return (
    <Screen tabs header={<PageHead title="Claims" />} scrollRef={scroll}>
      {!claims.length ? (
        // First run: nothing owed yet, so no big $0.00 standing in for a figure. Plain text, not a
        // card: a card here read like a claim you could open. No rules line: it explains how an
        // amount was worked out, and there's no amount yet; the rules are under the profile
        // button (Edward, 5 Dec).
        <>
          <T v="h2">No claims yet</T>
          <Gap h={6} />
          <T v="bodySmall">Every stop past free time lands here as a claim.</T>
        </>
      ) : (
        <>
          {/* The amount card, as on Today, the stop summary and the claim (Edward, 5 Dec): it was a
              bare figure in its own size and tracking, with the rules and an underlined web link
              under it. The rules are one tap away on the profile button. */}
          <AmountCard
            label="Still owed to you"
            amount={money(owed)}
            basis={
              open.length
                ? `${open.length} open claim${open.length > 1 ? 's' : ''}${oldest > 1 ? ` · oldest ${oldest} days` : ''}`
                : 'Every claim is paid.'
            }
            // Lit whenever something's owed, a claim needing you or not (Edward, 6 Dec: keep the
            // glow): the total is money earned; the red row under it says what needs doing.
            lit={owed > 0}
          />
        </>
      )}
      {/* Grouped by what you do next, not by open or paid (Edward, 1 Dec): what needs you, what's
          waiting on payroll, what's paid. Empty groups don't show. */}
      {mine.length || toFix.length ? (
        <>
          <Gap h={24} />
          <T v="bodyStrong">Needs you</T>
          <Gap h={8} />
          {mine.length ? <RailList>{mine.map((c) => <ClaimRow key={c.id} c={c} twin={twins.has(c.id)} />)}</RailList> : null}
          {toFix.length ? (
            <>
              {mine.length ? <Gap h={12} /> : null}
              <Card flagged onPress={() => router.push('/history')}>
                <T v="bodyStrong">
                  {toFix.length === 1 ? `${toFix[0].place} shows a ${dur(toFix[0].leave - toFix[0].arrive)} wait` : `${toFix.length} stops ran over a day`}
                </T>
                <Gap h={4} />
                <T v="bodySmall">
                  {`Did you forget to tap “I left”? ${toFix.length === 1 ? 'It isn’t a claim' : 'They aren’t claims'} until you fix ${toFix.length === 1 ? 'it' : 'them'}.`}
                </T>
              </Card>
            </>
          ) : null}
        </>
      ) : null}
      {waiting.length ? (
        <>
          <Gap h={24} />
          {/* The settlement scan in the section's head, as a small pill like Edit on the times
              cards (Edward, 6 Dec): it acts on these claims, so it sits with them, and in the
              head it can't be taken for a claim or for the page's main button. */}
          <View onLayout={(e) => setWaitingY(e.nativeEvent.layout.y)} style={styles.sectionHead}>
            <T v="bodyStrong" style={styles.flex}>
              Waiting on pay
            </T>
            <Tappable
              accessibilityRole="button"
              accessibilityLabel="Scan your settlement"
              accessibilityHint={`Marks ${waiting.length > 1 ? 'these claims' : 'this claim'} paid or short`}
              onPress={() => router.push('/settlement')}
              hitSlop={8}
              style={styles.headPill}
            >
              <CameraIcon c={color.ink} size={18} />
              <T v="labelControl" style={{ fontSize: 17 }}>
                Scan settlement
              </T>
            </Tappable>
          </View>
          <Gap h={8} />
          <RailList>{waiting.map((c) => <ClaimRow key={c.id} c={c} lit={c.id === fresh} twin={twins.has(c.id)} />)}</RailList>
          {/* The settlement check sits with the claims it checks: one scan of the weekly statement
              marks each of these paid or short, instead of opening them one by one. */}
        </>
      ) : null}
      {paid.length ? (
        <>
          <Gap h={24} />
          <T v="bodyStrong">Paid</T>
          <Gap h={8} />
          <RailList>{paid.map((c) => <ClaimRow key={c.id} c={c} twin={twins.has(c.id)} />)}</RailList>
        </>
      ) : null}
    </Screen>
  );
}

/**
 * One claim, read like a row of Uber's ride list: the claim sheet with its stage badge (red needs
 * you, grey is waiting on them, lime is paid), the place with the amount on its right, where it
 * stands in a few words, and the day. What to do next lives on the claim, not here.
 */
function ClaimRow({ c, lit, twin }: { c: Claim; lit?: boolean; twin?: boolean }) {
  const w = stageWords(c);
  const no = loadNo(c.load);
  const amount = money(c.stage === 'paid' ? c.owed : c.left);
  const flag = w.tone === 'flag';
  return (
    <View>
      <RailRow
      art={<ClaimArt stage={c.stage} />}
      title={c.load.name}
      figure={amount}
      // The amount stays white like the total: red money reads as money lost. The stage line
      // (and the sheet's badge) already say it needs you.
      // "Paid $20.00" alone, in red, read as good news: say it's short.
      line={c.stage === 'short' && c.paid > 0 ? `Short · paid ${money(c.paid)}` : w.chip}
      lineTone={flag ? 'flag' : undefined}
      // When another claim has the same place, day and load, the time is what tells them apart
      // (Edward, 6 Dec), in the load's place: all three didn't fit on one line.
      meta={twin ? `${c.load.day} · ${clock(c.load.arrive)}` : no ? `${c.load.day} · Load ${no}` : c.load.day}
      accessibilityHint={w.note || undefined}
      onPress={() => router.push(`/claim?id=${encodeURIComponent(c.id)}`)}
      />
      {lit ? <Lit /> : null}
    </View>
  );
}

/** A lime wash over the row just sent, fading out (still for Reduce Motion, then gone). */
function Lit() {
  const reduce = useReduceMotion();
  const [o] = useState(() => new Animated.Value(0.14));
  useEffect(() => {
    const t = Animated.timing(o, { toValue: 0, duration: reduce ? 0 : 1600, delay: reduce ? 2400 : 900, useNativeDriver: true });
    t.start();
    return () => t.stop();
  }, [o, reduce]);
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.lit, { opacity: o }]} />;
}


const styles = StyleSheet.create({
  lit: { backgroundColor: color.signal },
  flex: { flex: 1 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  // 44 tall, Apple's minimum for a control, as the app's other standalone pills (Back, the
  // scanner's File) are: at 32 like Edit it looked small (Edward, 6 Dec). Edit can be 32
  // because the whole card around it is the tap target; this stands alone.
  headPill: { height: 44, paddingHorizontal: 16, borderRadius: 22, borderCurve: 'continuous', backgroundColor: color.slab2, flexDirection: 'row', alignItems: 'center', gap: 8 },
  centre: { alignItems: 'center' },
  // Pulled back by the "$"'s own side space (0.085 of the size), as Figure does, to line up.
});
