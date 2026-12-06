import { StyleSheet, View } from 'react-native';
import { Card, Gap, Row, T } from './ui';
import { type Claim } from '../logic/claims';
import { clock, dur, money, rateShort } from '../logic/format';
import { loadNo } from '../logic/sampleData';
import { rulesLine } from '../logic/detention';
import { useStore } from '../state/AppStore';
import { currentClaimId } from '../state/currentClaim';
import { color } from '../theme/tokens';

/**
 * The claim sheet: the proof for one load, as dispatch gets it. Shown on the claim's own page
 * (Edward, 6 Dec: a "See the claim sheet" button led to a second page for the same claim).
 */
export function ClaimSheetCard({ c }: { c: Claim }) {
  const { s } = useStore();
  const l = c.load;
  const no = loadNo(l);
  const hist = s.history.find((h) => h.id === c.id);
  const bol = c.id === currentClaimId(s) ? s.stop.bol : !!hist?.bol;
  return (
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
      {/* What's true about the BOL: added or not; the photo isn't kept (Edward, 5 Dec). */}
      <Line k="BOL" v={bol ? 'Added' : 'None'} />
      <View style={styles.rule} />
      <Gap h={8} />
      <T v="bodyTiny">Times recorded by the driver’s phone at the facility.</T>
    </Card>
  );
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
