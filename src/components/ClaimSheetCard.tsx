import { StyleSheet, View } from 'react-native';
import { Card, Gap, T } from './ui';
import { TimesHead } from './Slab';
import { type Claim } from '../logic/claims';
import { clock, dur, durShort, money, rateShort } from '../logic/format';
import { useStore } from '../state/AppStore';
import { currentClaimId } from '../state/currentClaim';
import { color } from '../theme/tokens';

/**
 * The claim sheet on the claim's page, in the stop summary's Times card (Edward, 6 Dec: "higher
 * fidelity"): a head with the label and one pill, then label-and-value rows with a line between
 * each, the figure that matters last and bold. Top to bottom it reads as the sum: the times, the
 * policy, the time past free time, what that's owed. The facility, day and load are the page's
 * own header right above it, so they aren't repeated here.
 */
export function ClaimSheetCard({ c, onResend }: { c: Claim; /** Send again, once it's been sent. */ onResend?: () => void }) {
  const { s } = useStore();
  const l = c.load;
  const r = s.rules;
  const hist = s.history.find((h) => h.id === c.id);
  const bol = c.id === currentClaimId(s) ? s.stop.bol : !!hist?.bol;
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
  return (
    <Card>
      <TimesHead label="Claim sheet" action={onResend ? { label: 'Send again', onPress: onResend } : undefined} />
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
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // The stop summary's row: 14 above and below, baseline-aligned.
  line: { flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingVertical: 14 },
  last: { paddingBottom: 0 },
  divider: { height: 1, backgroundColor: color.line },
});
