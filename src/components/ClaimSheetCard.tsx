import { StyleSheet, View } from 'react-native';
import { Card, Gap, T } from './ui';
import { TimesHead } from './Slab';
import { type Claim } from '../logic/claims';
import { clock, dur, durShort, money, rateShort } from '../logic/format';
import { useStore } from '../state/AppStore';
import { currentClaimId } from '../state/currentClaim';
import { color } from '../theme/tokens';
import { Tappable } from './Tappable';

/**
 * The claim sheet on the claim's page, in the stop summary's Times card (Edward, 6 Dec: "higher
 * fidelity"; the sheet should be editable): a head with the label and Edit, then label-and-value rows with a line between
 * each, the figure that matters last and bold. Top to bottom it reads as the sum: the times, the
 * policy, the time past free time, what that's owed. The facility, day and load are the page's
 * own header right above it, so they aren't repeated here.
 */
export function ClaimSheetCard({ c }: { c: Claim }) {
  const { s, a } = useStore();
  const l = c.load;
  const r = s.rules;
  const hist = s.history.find((h) => h.id === c.id);
  const current = c.id === currentClaimId(s);
  const bol = current ? s.stop.bol : !!hist?.bol;
  // Paid claims are settled: their times stay as they were paid.
  const edit = c.stage === 'paid' ? undefined : current ? a.openFix : hist ? () => a.openFixLogged(c.id) : undefined;
  const rows: { k: string; v: string; strong?: boolean }[] = [
    { k: 'Arrived', v: clock(l.arrive) },
    { k: 'Left', v: clock(l.leave) },
    ...(c.c.minus ? [{ k: 'Off-duty break', v: `${dur(c.c.minus)}, not counted` }] : []),
    { k: 'Free time', v: `${durShort(r.free)} from ${r.start === 'appt' ? 'appointment' : 'arrival'}` },
    { k: 'Rate', v: rateShort(r.rate) },
    { k: 'Past free time', v: dur(c.c.paidMin) },
    { k: 'BOL', v: bol ? 'Added' : 'None' },
    { k: 'Owed', v: money(c.owed), strong: true },
  ];
  const card = (
    <Card>
      {edit ? (
        <TimesHead label="Claim sheet" />
      ) : (
        <T v="labelSmall" c={color.sub} style={styles.head}>
          Claim sheet
        </T>
      )}
      {rows.map((x, i) => (
        <View key={x.k}>
          {i > 0 ? <View style={styles.divider} /> : null}
          <View style={[styles.line, i === rows.length - 1 && styles.last]} accessible accessibilityLabel={`${x.k}: ${x.v}`}>
            <T v="body" c={x.strong ? color.ink : color.sub} style={styles.flex}>
              {x.k}
            </T>
            <T v={x.strong ? 'bodyStrong' : 'body'} c={color.ink}>
              {x.v}
            </T>
          </View>
        </View>
      ))}
      <Gap h={12} />
      <T v="bodyTiny">Times are from your phone’s location at the facility.</T>
    </Card>
  );
  // The card is the times, so editing is on it, as on the stop summary: "Claim sheet · Edit",
  // and the whole card opens Fix a time.
  return edit ? (
    <Tappable accessibilityRole="button" accessibilityLabel="Claim sheet" accessibilityHint="Opens the times to fix them" onPress={edit} highlight="none" give={0.985}>
      {card}
    </Tappable>
  ) : (
    card
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // The stop summary's row: 14 above and below, baseline-aligned.
  line: { flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingVertical: 14 },
  last: { paddingBottom: 0 },
  divider: { height: 1, backgroundColor: color.line },
  // The head's height when there's no Edit pill, so the rows sit where they would with one.
  head: { height: 32, marginBottom: 8, lineHeight: 32 },
});
