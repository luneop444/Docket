import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { BackBar, Screen } from '../components/Chrome';
import { Figure, GlowCard } from '../components/Slab';
import { Button, Card, Fake, Gap, Row, T } from '../components/ui';
import { dur, money, rateShort } from '../logic/format';
import { placeOf } from '../logic/state';
import { tooLong } from '../logic/history';
import { bolGap, bolTimesOf, stopCalc, stopTime } from '../logic/stop';
import { useStore } from '../state/AppStore';
import { currentClaimId } from '../state/currentClaim';
import { useClaims } from '../state/useClaims';
import { color, fontFamily, type } from '../theme/tokens';

/** A time, with the original location time struck through if the driver fixed it. */
function TimeCell({ cur, orig, at }: { cur: number | null; orig?: number; at: (m: number) => string }) {
  if (cur == null) return <Text style={[styles.td, styles.none]}>—</Text>;
  return (
    <Text style={styles.td}>
      {orig != null && orig !== cur ? <Text style={styles.struck}>{at(orig)} </Text> : null}
      {at(cur)}
    </Text>
  );
}

/** Spoken form of a time cell: "1:48 PM", "2:05 PM, changed from 1:48 PM", or "none". */
function say(at: (m: number) => string, cur: number | null | undefined, orig?: number | null) {
  if (cur == null) return 'none';
  return orig != null && orig !== cur ? `${at(cur)}, changed from ${at(orig)}` : at(cur);
}

/**
 * One row of the Location / BOL table. Read as a single sentence ("In: location
 * 1:48 PM, BOL none") so screen reader users don't hear loose cells with no
 * column headers.
 */
function TRow({ label, loc, bol, spoken }: { label: string; loc: ReactNode; bol?: ReactNode; spoken: string }) {
  return (
    <View style={styles.tr} accessible role="group" accessibilityLabel={`${label}: ${spoken}`}>
      <Text style={[styles.td, styles.first]}>{label}</Text>
      <View style={styles.cell}>{loc}</View>
      {bol === undefined ? null : <View style={styles.cell}>{bol}</View>}
    </View>
  );
}

/** An empty cell: one mark for every kind of empty ("None" and "—" both read as nothing here). */
const None = () => <Text style={[styles.td, styles.none]}>—</Text>;

/** v1 11 Stop summary (+ 12 Fix a time sheet) */
export default function StopSummary() {
  const { s, a, ui } = useStore();
  const st = s.stop;
  // Audit #4: BOL times are read by AI. The driver checks them against the paper before they count,
  // and they never replace location times (detention below is always figured from location).
  // Times read and confirmed on the BOL sheet were already checked there: don't ask twice.
  const [check, setCheck] = useState<'ask' | 'ok' | 'no'>(st.bolTimes ? 'ok' : 'ask');
  const c = stopCalc(st, s.now, s.rules);
  const read = bolTimesOf(st);
  const aiRead = !!st.bol && read != null;
  const bol = aiRead && check !== 'no' ? read : null;
  const gap = bolGap(st);
  const orig = st.edited;
  // Owed detention: the claim goes to dispatch from here, while the deadline is far off.
  const id = currentClaimId(s);
  const claim = useClaims().find((c) => c.id === id);
  const sendable = claim && claim.stage === 'unsent';
  // The BOL's own wait, when it has both times.
  const bolWait = bol && bol.in != null && bol.out != null && bol.out >= bol.in ? bol.out - bol.in : null;
  // A time that's on another day than today carries its weekday ("Tue 10:04 PM"), as on Today:
  // "In 10:04 PM, Out 1:00 AM" next to a 26h 56m wait read as wrong (Edward, 3 Dec).
  const at = stopTime(st, s.now);
  // The BOL column only when the BOL gave a time: a column of dashes said nothing.
  const showBol = !!bol && (bol.in != null || bol.out != null);
  // Over a day at the dock: "I left" was likely missed, so it's not a claim until fixed (as on
  // Today and Claims), and its money isn't shown as owed.
  const long = tooLong({ arrive: st.arrive ?? s.now, leave: st.leave ?? s.now });
  // The line under the table. While the check is asked, the question below says it instead.
  const note = [
    !st.bol
      ? 'Your times only. No BOL photo.'
      : check === 'no'
        ? 'BOL times not used. Detention is figured from your times.'
        : aiRead && check === 'ask'
          ? ''
          : gap == null
            ? `No times read off the BOL.${st.bolTimes?.note ? ` ${st.bolTimes.note}` : ''}`
            : gap <= 15
              ? `Your times and the BOL’s agree within ${Math.max(1, Math.round(gap))} minute${Math.round(gap) > 1 ? 's' : ''}.`
              : `Your times and the BOL’s are ${dur(gap)} apart. Your company may go by the BOL. Fix a time if yours is off.`,
    check === 'ok' ? 'You checked them against the paper.' : '',
    orig ? 'You fixed a time. The original is kept.' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Screen
      header={<BackBar label="Today" onPress={() => router.navigate('/today')} />}
      footer={
        <>
          {long ? (
            <>
              <Button label="Fix when you left" onPress={a.openFix} />
              <Button label="Not now" variant="text" onPress={() => router.navigate('/today')} />
            </>
          ) : (
            <>
              {sendable ? (
                <Button label="Send claim to dispatch" onPress={() => router.push(`/claim-sheet?id=${encodeURIComponent(claim.id)}`)} />
              ) : (
                <Button label="Done" onPress={() => router.navigate('/today')} />
              )}
              <Button label="Fix a time" variant="text" onPress={a.openFix} />
            </>
          )}
        </>
      }
    >
      <T v="bodySmall">Stop logged{placeOf(s.load).load ? ` for load ${placeOf(s.load).load}` : ''}</T>
      <Gap h={8} />
      <T v="h2">{placeOf(s.load).name}</T>
      <Gap h={20} />
      {/* The amount first, as on Today and the claim (Edward, 1 Dec). The glowing card, not solid
          lime: solid lime means paid everywhere else, and this isn't paid yet. */}
      {long ? (
        <Card flagged>
          <T v="bodyStrong">{`${dur(c.wait)} at the dock`}</T>
          <Gap h={4} />
          <T v="bodySmall">Did you forget to tap “I left”? It isn’t a claim until you fix it.</T>
        </Card>
      ) : (
        // Lit only when something is owed: lime is paid time, and a stop inside free time has none.
        <GlowCard tone={c.owed > 0 ? 'lit' : 'plain'}>
          <T v="bodySmall" c={color.sub}>Detention owed</T>
          <Figure text={money(c.owed)} style={[type.numberL, styles.figure, { color: color.ink }]} />
          <Gap h={4} />
          <T v="bodySmall" c={color.sub}>
            {`${dur(c.paidMin)} past free time at ${rateShort(s.rules.rate)}${c.minus ? `, after a ${dur(c.minus)} break` : ''}`}
          </T>
        </GlowCard>
      )}
      <Gap h={16} />
      <Card>
        <View style={styles.thead} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
          <Text style={[styles.th, styles.first]} />
          {/* "Yours": Docket's record of the stop (In from your location, Checked in from your
              tap), against the facility's on the BOL. "Location" read as a place (Edward, 3 Dec). */}
          <Text style={styles.th}>Yours</Text>
          {showBol ? (
            <Text style={styles.th}>
              BOL{aiRead ? ' · AI' : ''} {read?.sample ? <Fake label="Sample" /> : null}
            </Text>
          ) : null}
        </View>
        <TRow label="In" spoken={`yours ${say(at, st.arrive, orig?.arrive)}${showBol ? `, BOL ${say(at, bol!.in)}` : ''}`} loc={<TimeCell at={at} cur={st.arrive} orig={orig?.arrive} />} bol={showBol ? <TimeCell at={at} cur={bol!.in} /> : undefined} />
        <TRow label="Checked in" spoken={`yours ${say(at, st.checkin)}`} loc={<TimeCell at={at} cur={st.checkin} />} bol={showBol ? <None /> : undefined} />
        {st.brk ? <TRow label="Off-duty break" spoken={dur(st.brk)} loc={<Text style={styles.td}>{dur(st.brk)}</Text>} bol={showBol ? <None /> : undefined} /> : null}
        <TRow label="Out" spoken={`yours ${say(at, st.leave, orig?.leave)}${showBol ? `, BOL ${say(at, bol!.out)}` : ''}`} loc={<TimeCell at={at} cur={st.leave} orig={orig?.leave} />} bol={showBol ? <TimeCell at={at} cur={bol!.out} /> : undefined} />
        {/* Total wait as the table's last row: it was a card of its own for one number. */}
        <TRow
          label="Total wait"
          spoken={`yours ${dur(c.wait)}${bolWait != null ? `, BOL ${dur(bolWait)}` : ''}`}
          loc={<Text style={styles.td}>{dur(c.wait)}</Text>}
          bol={showBol ? bolWait != null ? <Text style={styles.td}>{dur(bolWait)}</Text> : <None /> : undefined}
        />
        {note ? (
          <T v="bodyTiny" style={{ marginTop: 8 }}>
            {note}
          </T>
        ) : null}
      </Card>
      {/* The check right under the times it asks about; it was above them, so you read down and
          came back up to answer. */}
      {aiRead && check === 'ask' ? (
        <>
          <Gap h={12} />
          <Card>
            <Row style={{ gap: 12, alignItems: 'flex-start' }}>
              {ui.photoUri ? <Image source={{ uri: ui.photoUri }} style={styles.thumb} accessibilityLabel="Your BOL photo" /> : null}
              <View style={{ flex: 1 }}>
                <T v="bodyStrong">Do the BOL times match the paper?</T>
                <Gap h={4} />
                <T v="bodySmall">AI read them from your photo and can misread handwriting. Detention uses your times either way.</T>
              </View>
            </Row>
            <Gap h={12} />
            <Row style={{ gap: 8 }}>
              <Button label="They match" small style={{ flex: 1 }} onPress={() => setCheck('ok')} />
              <Button label="They’re wrong" variant="white" small style={{ flex: 1 }} onPress={() => setCheck('no')} />
            </Row>
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  thead: { flexDirection: 'row', paddingVertical: 6, gap: 12 },
  th: { ...type.bodyTiny, fontFamily: fontFamily.medium, color: color.sub, flex: 1, textAlign: 'right' },
  // The labels need less room than times with a weekday ("Tue 12:25 AM").
  first: { textAlign: 'left', flex: 0.8 },
  // The same 12 between columns as the header, so each time sits under its heading.
  tr: { flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: color.line, paddingVertical: 10 },
  cell: { flex: 1, alignItems: 'flex-end' },
  td: { flex: 1, fontFamily: fontFamily.semibold, fontSize: 15, color: color.ink, fontVariant: ['tabular-nums'], textAlign: 'right' },
  none: { fontFamily: fontFamily.regular, color: color.sub },
  thumb: { width: 56, height: 72, borderRadius: 8, backgroundColor: color.raise2 },
  figure: { fontVariant: ['tabular-nums'], marginTop: 2 },
  struck: { fontFamily: fontFamily.regular, color: color.sub, textDecorationLine: 'line-through' },
});
