import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { BackBar, Screen } from '../components/Chrome';
import { Button, Card, Gap, Row, T } from '../components/ui';
import { claimSheetText, shortDate } from '../logic/claims';
import { clock, dur, money, rateShort } from '../logic/format';
import { loadNo } from '../logic/sampleData';
import { rulesLine } from '../logic/detention';
import { useStore } from '../state/AppStore';
import { currentClaimId } from '../state/currentClaim';
import { markFresh } from '../state/freshClaim';
import { useClaims } from '../state/useClaims';
import { color } from '../theme/tokens';

/**
 * The claim sheet: the proof for one load, sent to dispatch from the dock. Many companies
 * want a detention claim within a day or two, so this is made the moment the stop ends,
 * and the same sheet backs every follow-up after.
 */
export default function ClaimSheet() {
  const { s, a } = useStore();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const claims = useClaims();
  const c = claims.find((x) => x.id === id);
  const sends = c ? c.events.filter((e) => e.k === 'sent').length : 0;
  // A claim already sent: Back goes straight to the Claims list in one tap, whatever led here.
  // Not sent yet: back to where you came from (the stop, the claim).
  const back = () => {
    if (sends > 0) {
      if (router.canDismiss()) router.dismissAll();
      router.navigate('/paycheck');
    } else if (router.canGoBack()) router.back();
    else router.navigate('/paycheck');
  };

  // A send happens in the message sheet; it only counts when the share went out (a cancelled
  // share changes nothing, so this never fires). The first send closes the whole create flow at
  // once and lands on Claims with the claim lit; a resend stays here (Edward, 2 Dec).
  const prevSends = useRef(sends);
  useEffect(() => {
    const before = prevSends.current;
    prevSends.current = sends;
    if (!c || sends <= before || before > 0) return;
    markFresh(c.id);
    if (router.canDismiss()) router.dismissAll();
    router.navigate('/paycheck');
  }, [sends, c]);

  if (!c) {
    return (
      <Screen header={<BackBar label={sends > 0 ? 'Claims' : undefined} fallback="Claims" onPress={back} />}>
        <T v="h2">No claim here</T>
        <Gap h={8} />
        <T v="bodySmall">This stop isn’t owed detention, or it was removed.</T>
      </Screen>
    );
  }

  const l = c.load;
  const no = loadNo(l);
  const isCurrent = id === currentClaimId(s);
  const hist = s.history.find((h) => h.id === c.id);
  const bol = isCurrent ? s.stop.bol : !!hist?.bol;
  const sent = c.events.filter((e) => e.k === 'sent').at(-1);
  const send = () => a.openClaimMessage([c.id], 'sent', claimSheetText(c, s.rules, bol));

  return (
    <Screen
      header={<BackBar label={sends > 0 ? 'Claims' : undefined} fallback="Claims" onPress={back} />}
      footer={<Button label={sent ? 'Send it again' : 'Send claim'} onPress={send} />}
    >
      <Row base>
        <T v="h2" style={styles.flex}>Claim sheet</T>
      </Row>
      <Gap h={4} />
      <T v="bodySmall">
        {sent
          ? `${sends > 1 ? 'Sent again' : 'Sent'} ${shortDate(sent.at)}, ${clock(minuteOfDay(sent.at))}. It stays in Claims until it’s paid.`
          : 'Send it today. Many companies set a 24 to 48 hour deadline for detention claims.'}
      </T>
      <Gap h={16} />
      <Card style={styles.sheet}>
        <Row base>
          <T v="bodyStrong" style={styles.flex}>Detention claim</T>
          {no ? <T v="bodyTiny">Load {no}</T> : null}
        </Row>
        <View style={styles.rule} />
        <Line k="Facility" v={l.name} />
        <Line k="Day" v={l.day} />
        <Line k="Arrived" v={`${clock(l.arrive)}, from location`} />
        <Line k="Left" v={`${clock(l.leave)}, from location`} />
        {c.c.minus ? <Line k="Break" v={`${dur(c.c.minus)}, not counted`} /> : null}
        <Line k="Policy" v={rulesLine(s.rules)} />
        <View style={styles.rule} />
        <Row base>
          <T v="bodySmall" style={styles.flex}>
            {dur(c.c.paidMin)} past free time at {rateShort(s.rules.rate)}
          </T>
          <T v="numberS">{money(c.owed)}</T>
        </Row>
        <View style={styles.rule} />
        {/* What's true about the BOL: added or not. It was a grey box reading "Signed BOL photo on
            file" that looked like a button, and the photo isn't kept (Edward, 5 Dec). */}
        <Line k="BOL" v={bol ? 'Added' : 'None'} />
        <View style={styles.rule} />
        <Gap h={8} />
        <T v="bodyTiny">Times recorded by the driver’s phone at the facility.</T>
      </Card>
    </Screen>
  );
}

/** Minutes since midnight, for clock(). */
function minuteOfDay(ms: number) {
  const d = new Date(ms);
  return d.getHours() * 60 + d.getMinutes();
}

function Line({ k, v }: { k: string; v: string }) {
  return (
    <View style={styles.line}>
      <T v="bodySmall" style={styles.key}>{k}</T>
      <T v="bodySmall" c={color.ink} style={styles.flex}>{v}</T>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // The sheet is the document dispatch sees: graphite paper, the v8 corner.
  sheet: { backgroundColor: color.slab, borderRadius: 28, gap: 10, boxShadow: 'none' },
  rule: { height: 1, backgroundColor: color.line },
  line: { flexDirection: 'row', gap: 12 },
  key: { width: 76 },
});
