import { router } from 'expo-router';
import { BackBar, PageTitle, Screen } from '../components/Chrome';
import { AmountCard, TimesHead } from '../components/Slab';
import { NOT_A_STOP, Tappable } from '../components/Tappable';
import { TimesColumns, TimesDivider, TimesRow } from '../components/TimesTable';
import { Button, Card, Gap, T } from '../components/ui';
import { dur, money, rateShort } from '../logic/format';
import { placeOf } from '../logic/state';
import { tooLong } from '../logic/history';
import { bolTimesOf, stopCalc, stopTime } from '../logic/stop';
import { useStore } from '../state/AppStore';
import { useSendClaim } from '../state/useSendClaim';
import { currentClaimId } from '../state/currentClaim';
import { useClaims } from '../state/useClaims';
import { color } from '../theme/tokens';

/** Spoken form of a time: "1:48 PM", "2:05 PM, changed from 1:48 PM", or "none". */
function say(at: (m: number) => string, cur: number | null | undefined, orig?: number | null) {
  if (cur == null) return 'none';
  return orig != null && orig !== cur ? `${at(cur)}, changed from ${at(orig)}` : at(cur);
}

/**
 * One row of the Yours / BOL comparison, in Today's row type (grey label, white value, the last
 * row bold; Edward, 6 Dec): it was white bold labels and bold values everywhere, so nothing
 * stood out. Read as one sentence ("Out: yours 3:00 PM, BOL 2:20 PM").
 */

/** v1 11 Stop summary (+ 12 Fix a time sheet) */
export default function StopSummary() {
  const { s, a } = useStore();
  const st = s.stop;
  // BOL times are read by AI and shown beside yours, marked as such; they never replace yours
  // (detention is always figured from your times). No "Do they match the paper?" card under the
  // table (Edward, 5 Dec): detention doesn't change with the answer, and Edit fixes a time.
  const c = stopCalc(st, s.now, s.rules);
  const read = bolTimesOf(st);
  const aiRead = !!st.bol && read != null;
  const bol = aiRead ? read : null;
  const orig = st.edited;
  // Owed detention: the claim goes to dispatch from here, while the deadline is far off.
  const id = currentClaimId(s);
  const claim = useClaims().find((c) => c.id === id);
  const { send: sendClaim, later: sendLater } = useSendClaim(claim);
  const sendable = claim && claim.stage === 'unsent';
  // The BOL's own wait, when it has both times.
  const bolWait = bol && bol.in != null && bol.out != null && bol.out >= bol.in ? bol.out - bol.in : null;
  // A time that's on another day than today carries its weekday ("Tue 10:04 PM"), as on Today:
  // "In 10:04 PM, Out 1:00 AM" next to a 26h 56m wait read as wrong (Edward, 3 Dec).
  const at = stopTime(st, s.now);
  // The BOL column only when the BOL gave a time: a column of dashes said nothing.
  const showBol = !!bol && (bol.in != null || bol.out != null);
  // A BOL time more than 15 minutes from yours, and what the BOL's times would pay.
  const offIn = showBol && bol!.in != null && st.arrive != null && Math.abs(bol!.in - st.arrive) > 15;
  const offOut = showBol && bol!.out != null && st.leave != null && Math.abs(bol!.out - st.leave) > 15;
  const off = offIn || offOut;
  const byBol = off ? stopCalc({ ...st, arrive: bol!.in ?? st.arrive, leave: bol!.out ?? st.leave }, s.now, s.rules).owed : null;
  // Over a day at the dock: "I left" was likely missed, so it's not a claim until fixed (as on
  // Today and Claims), and its money isn't shown as owed.
  const long = tooLong({ arrive: st.arrive ?? s.now, leave: st.leave ?? s.now });
  // The line under the table: said only when there's something to say.
  const note = [
    !st.bol ? 'No BOL added. These are your times.' : !showBol ? `No times read off the BOL.${st.bolTimes?.note ? ` ${st.bolTimes.note}` : ''}` : '',
    // One short line (Edward, 6 Dec: "more scannable"): the red and the Owed row already say it's off.
    off ? 'Your company may pay by the BOL.' : '',
    orig ? 'You fixed a time. The original is kept.' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Screen header={<BackBar label="Today" onPress={() => router.navigate('/today')} />}>
      {/* The place, then the load and times under it, as on Today and the claim. */}
      <PageTitle text={placeOf(s.load).name}>
        <T v="h2">{placeOf(s.load).name}</T>
      </PageTitle>
      <Gap h={4} />
      <T v="bodySmall" c={color.sub}>
        {placeOf(s.load).load ? `Load ${placeOf(s.load).load} · ` : ''}
        {st.arrive != null ? `${at(st.arrive)} – ${at(st.leave ?? s.now)}` : ''}
      </T>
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
        <AmountCard
          label="Detention owed"
          amount={money(c.owed)}
          basis={`${dur(c.paidMin)} past free time at ${rateShort(s.rules.rate)}${c.minus ? `, after a ${dur(c.minus)} break` : ''}`}
          lit={c.owed > 0}
        />
      )}
      <Gap h={12} />
      {/* The card is the times, so editing them is on it, as on Today: "Times · Edit", and the
          whole card opens Fix a time (no separate "Fix a time" button under the main one). */}
      <Tappable accessible={false} focusable={false} {...NOT_A_STOP} onPress={a.openFix} highlight="none" give={0.985}>
        <Card>
          <TimesHead label="Times" onEdit={a.openFix} />
          {showBol ? (
            <TimesColumns />
          ) : null}
          {showBol ? <TimesDivider /> : null}
          <TimesRow
            k="In"
            yours={st.arrive != null ? at(st.arrive) : '—'}
            was={orig?.arrive != null && orig.arrive !== st.arrive ? at(orig.arrive) : undefined}
            bol={showBol ? (bol!.in != null ? at(bol!.in) : '—') : undefined}
            off={offIn}
            spoken={`yours ${say(at, st.arrive, orig?.arrive)}${showBol ? `, BOL ${say(at, bol!.in)}` : ''}`}
          />
          <TimesDivider />
          {st.brk ? (
            <>
              <TimesRow k="Off-duty break" yours={dur(st.brk)} bol={showBol ? '—' : undefined} spoken={dur(st.brk)} />
              <TimesDivider />
            </>
          ) : null}
          <TimesRow
            k="Out"
            yours={st.leave != null ? at(st.leave) : '—'}
            was={orig?.leave != null && orig.leave !== st.leave ? at(orig.leave) : undefined}
            bol={showBol ? (bol!.out != null ? at(bol!.out) : '—') : undefined}
            off={offOut}
            spoken={`yours ${say(at, st.leave, orig?.leave)}${showBol ? `, BOL ${say(at, bol!.out)}` : ''}`}
          />
          <TimesDivider />
          {/* "At the dock", as Today calls it (it was "Total wait"). Checked in goes: the BOL
              has no time for it and it doesn't change what's owed. */}
          <TimesRow
            k="At the dock"
            yours={dur(c.wait)}
            bol={showBol ? (bolWait != null ? dur(bolWait) : '—') : undefined}
            spoken={`yours ${dur(c.wait)}${showBol ? `, BOL ${bolWait != null ? dur(bolWait) : 'none'}` : ''}`}
            strong
            last={!off}
          />
          {/* Only when the BOL is off: what it would pay, so the difference reads in money. When
              they agree, a two-minute gap still moves the money ($16.00 against $14.67), and
              showing that would cast doubt on a BOL that backs you up. */}
          {off ? (
            <>
              <TimesDivider />
              <TimesRow
                k="Owed"
                yours={money(c.owed)}
                bol={byBol != null ? money(byBol) : '—'}
                off
                strong
                last
                spoken={`yours ${money(c.owed)}, by the BOL ${byBol != null ? money(byBol) : 'none'}`}
              />
            </>
          ) : null}
          {note ? (
            <>
              <Gap h={12} />
              <T v="bodyTiny">{note}</T>
            </>
          ) : null}
        </Card>
      </Tappable>
      {/* The next step inline under the cards, as on Today: pinned to the bottom it needed a fade
          over whatever scrolled under it (Edward, 5 Dec). */}
      <Gap h={28} />
      {long ? (
        <>
          <Button label="Fix when you left" onPress={a.openFix} />
          <Button label="Not now" variant="text" onPress={() => router.navigate('/today')} />
        </>
      ) : sendable ? (
        <>
          <Button label="Send claim to dispatch" onPress={sendClaim} />
          <Button label="Send later" variant="text" onPress={sendLater} />
        </>
      ) : (
        <Button label="Done" onPress={() => router.navigate('/today')} />
      )}
    </Screen>
  );
}
