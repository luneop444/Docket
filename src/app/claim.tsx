import { AmountCard } from '../components/Slab';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { BackBar, Screen } from '../components/Chrome';
import { Button, Card, Gap, T } from '../components/ui';
import { followUpText, shortDate, stageWords, type Claim, type ClaimEvent } from '../logic/claims';
import { dur, money } from '../logic/format';
import { loadNo } from '../logic/sampleData';
import { useStore } from '../state/AppStore';
import { useSendClaim } from '../state/useSendClaim';
import { useClaims } from '../state/useClaims';
import { useNow } from '../state/useNow';
import { color } from '../theme/tokens';
import { ClaimCue, type CueStage } from '../components/Thumbs';
import { ClaimSheetCard } from '../components/ClaimSheetCard';
import { CameraIcon, CheckIcon, ShareIcon } from '../components/Icons';

/**
 * One claim, start to finish: every step with its date, then the next one. After a claim
 * goes unpaid: ask the fleet manager, then put it to payroll in writing. For company
 * drivers detention is company policy, not law, so the lever is a clean, dated record.
 */
export default function ClaimDetail() {
  const { s, a } = useStore();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const c = useClaims().find((x) => x.id === id);
  const { send: sendClaim } = useSendClaim(c);
  const now = useNow();
  const back = () => (router.canGoBack() ? router.back() : router.navigate('/paycheck'));

  if (!c) {
    return (
      <Screen header={<BackBar fallback="Claims" onPress={back} />}>
        <T v="h2">No claim here</T>
        <Gap h={8} />
        <T v="bodySmall">It was removed, or the stop isn’t owed detention.</T>
      </Screen>
    );
  }

  const w = stageWords(c);
  const no = loadNo(c.load);
  const next = nextStep(c);
  const act = () => {
    if (next.k === 'sent') sendClaim();
    else if (next.k === 'check') router.push('/settlement');
    else if (next.k === 'asked' || next.k === 'payroll') a.openClaimMessage([c.id], next.k, followUpText([c], s.rules, next.k));
  };
  const markPaid = () => a.markClaimPaid(c.id);
  // The scan goes in the lit amount card; the steps that need you stay a white pill.
  const inCard = next.k === 'check' && w.tone !== 'flag';
  const days = Math.max(0, Math.floor((now - c.day) / 864e5));
  const amount = money(c.stage === 'paid' ? c.owed : c.left);
  const status =
    c.stage === 'paid'
      ? `Paid in full · ${dur(c.c.paidMin)} past free time`
      : c.paid > 0
        ? `Still owed · ${money(c.paid)} of ${money(c.owed)} paid`
        : `Owed to you · ${w.chip}`;

  return (
    <Screen header={<BackBar fallback="Claims" onPress={back} />}>
      <T v="h2">{c.load.name}</T>
      <Gap h={4} />
      <T v="bodySmall" c={color.sub}>
        {no ? `Load ${no} · ` : ''}
        {c.load.day}
        {c.stage !== 'paid' && days > 1 ? ` · ${days} days open` : ''}
      </T>
      {/* The same rhythm on every stop page: 4 under the place, 20 to the amount card, 12 between
          cards, 28 around a button. */}
      <Gap h={20} />
      {/* Laid out as Today lays out a stop you've left (Edward, 5 Dec: this page wasn't in the
          system): the amount as the page's figure, what it is under it, then the steps as rows in
          one card, each with the badge the claim wore in the list at that stage. Lime words only
          when it's paid; red when it needs you. */}
      {/* The amount card, as on Today and the summary. Lit unless the claim needs you: then its
          status is red and lime light around it would say the opposite. */}
      <AmountCard
        label={status}
        labelColor={c.stage === 'paid' ? color.signal : w.tone === 'flag' ? color.flag : undefined}
        amount={amount}
        lit={w.tone !== 'flag'}
        // Scan settlement in the amount card's foot, where the Claims tab has it (Edward, 6 Dec:
        // under the cards it was below the fold). The same action in the same place on both pages.
        // A follow-up that needs you (ask your fleet manager, write to payroll) is the white pill
        // there. Sending the claim itself is on the claim sheet card, the sheet it sends (Edward,
        // 6 Dec).
        action={
          inCard
            ? { label: 'Scan settlement', icon: (cc) => <CameraIcon c={cc} size={18} />, onPress: act }
            : next.button && next.k !== 'sent'
              ? { label: next.button, icon: (cc) => <ShareIcon c={cc} size={18} />, onPress: act, strong: true }
              : undefined
        }
      />

      {/* The sheet under the amount it explains, as on Today. */}
      <Gap h={12} />
      {/* Sending is at the foot of the sheet it sends, before and after the first send (Edward, 6
          Dec): Send claim sheet in white, then Resend claim sheet, quiet, with the same icon. */}
      <ClaimSheetCard
        c={c}
        onSend={next.k === 'sent' ? act : c.stage !== 'paid' ? sendClaim : undefined}
        again={next.k !== 'sent'}
      />
      {/* What's happened: a row per step, laid out as the sheet card. Before the first send
          there's nothing yet, so no card. */}
      {c.events.length ? (
        <>
          <Gap h={12} />
          <Card>
            <T v="labelSmall" c={color.sub} style={styles.head}>
              History
            </T>
            {c.events.map((e, i) => (
              <View key={i}>
                {i > 0 ? <View style={styles.divider} /> : null}
                <Row cue={eventCue(e, c)} title={eventTitle(e, c)} when={eventWhen(e)} last={i === c.events.length - 1} />
              </View>
            ))}
          </Card>
        </>
      ) : null}
      {/* Mark paid under the cards: a fallback, as the settlement scan is how a claim gets paid. */}
      {c.stage !== 'paid' ? <Gap h={28} /> : null}
      {c.stage !== 'paid' ? <Button label="Mark paid" variant="quiet" icon={(cc) => <CheckIcon c={cc} size={16} />} onPress={markPaid} /> : null}
      {next.k === 'payroll' || c.stage === 'payroll' ? (
        <>
          <Gap h={16} />
          <T v="bodyTiny">
            For company drivers, detention is set by company policy, not by law. A dated, written record with the claim sheet is the strongest thing you have.
          </T>
        </>
      ) : null}
    </Screen>
  );
}

/** What happens next, from where the claim is. */
function nextStep(c: Claim): { k?: 'sent' | 'check' | 'asked' | 'payroll'; title?: string; why?: string; button?: string } {
  switch (c.stage) {
    case 'unsent':
      return { k: 'sent', title: 'send the claim sheet to dispatch', why: 'Many companies set a 24 to 48 hour deadline.', button: 'Send claim sheet' };
    case 'waiting':
      return { k: 'check', title: 'check it on your next settlement', why: 'Docket asks on Today when it’s due.', button: 'Scan settlement' };
    case 'short':
      return c.paid > 0
        ? { k: 'asked', title: 'ask your fleet manager', why: 'It was paid less than you claimed.', button: 'Ask your fleet manager' }
        : { k: 'asked', title: 'ask your fleet manager, or wait a week', why: 'Detention is often a settlement late. It’s checked again next time.', button: 'Ask your fleet manager' };
    case 'asked':
      return { k: 'check', title: 'see if the next settlement pays it', why: 'Docket checks it again on Today.', button: 'Scan settlement' };
    case 'askedShort':
      return { k: 'payroll', title: 'put it to payroll in writing', why: 'Same claim sheet, with each settlement it was missing from.', button: 'Write to payroll' };
    case 'payroll':
      return { k: 'check', title: 'keep checking settlements', why: 'Your written record is saved with its date.', button: 'Scan settlement' };
    case 'paid':
      return {};
  }
}

function eventTitle(e: ClaimEvent, c: Claim): string {
  switch (e.k) {
    case 'sent':
      return 'Claim sent to dispatch';
    case 'check':
      if (e.whole) return `${e.label} settlement came up short overall`;
      if (e.got <= 0) return `Not on the ${e.label} settlement`;
      return e.got >= c.owed - 0.005 ? `Paid on the ${e.label} settlement` : `${e.label} settlement paid ${money(e.got)}`;
    case 'asked':
      return 'You asked your fleet manager';
    case 'payroll':
      return 'You wrote to payroll';
    case 'paid':
      return 'You marked it paid';
  }
}

const eventWhen = (e: ClaimEvent) => (e.k === 'check' ? `Checked ${shortDate(e.at)}` : shortDate(e.at));

/**
 * Each step wears the badge the claim wore in the list at that stage (Thumbs.tsx), so the list
 * and the history read as one: the red minus you saw in Claims is the settlement that was short.
 */
function eventCue(e: ClaimEvent, c: Claim): CueStage {
  if (e.k === 'sent') return 'sent';
  if (e.k === 'check') return !e.whole && e.got >= c.owed - 0.005 ? 'paid' : 'short';
  return e.k;
}

/** One step: its badge, what happened, and when (the next step: what and why, no badge). */
function Row({ cue, title, when, why, last }: { cue?: CueStage; title: string; when?: string; why?: string; last?: boolean }) {
  return (
    <View style={[styles.row, last && styles.rowLast]}>
      {cue ? <ClaimCue stage={cue} ring={color.raise} /> : <View style={styles.cueSpace} />}
      <View style={styles.flex}>
        <T v="body" c={cue ? color.ink : color.sub}>{title}</T>
        {why ? <T v="bodySmall" c={color.sub}>{why}</T> : null}
      </View>
      {when ? <T v="bodySmall" c={color.sub}>{when}</T> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  divider: { height: 1, backgroundColor: color.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  rowLast: { paddingBottom: 0 },
  // The claim sheet card's head, without its Edit pill.
  head: { height: 32, marginBottom: 8, lineHeight: 32 },
  cueSpace: { width: 22 },
});
