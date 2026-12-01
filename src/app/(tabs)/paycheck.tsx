import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Chip } from '../../components/Chip';
import { PageHead, Screen } from '../../components/Chrome';
import { ChevronRight } from '../../components/Icons';
import { Button, Card, Gap, ListCard, ListRow, press, Row, T } from '../../components/ui';
import { isOpen, stageWords, type Claim } from '../../logic/claims';
import { rulesLine, rulesShort } from '../../logic/detention';
import { dur, money } from '../../logic/format';
import { tooLong } from '../../logic/history';
import { loadNo } from '../../logic/sampleData';
import { useStore } from '../../state/AppStore';
import { useClaims } from '../../state/useClaims';
import { useNow } from '../../state/useNow';
import { color, type } from '../../theme/tokens';
import { Tappable } from '../../components/Tappable';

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
  // Stops that ran past a day, held out of claims until the driver fixes when they left.
  const toFix = s.history.filter((h) => tooLong(h) && !s.claims[h.id]?.length);
  const oldest = open.length ? Math.max(...open.map((c) => Math.floor((now - c.day) / 864e5))) : 0;

  return (
    <Screen tabs header={<PageHead title="Claims" />}>
      {!claims.length ? (
        // First run: nothing owed yet, so no big $0.00 standing in for a figure.
        <Card>
          <T v="bodyStrong">No claims yet</T>
          <Gap h={4} />
          <T v="bodySmall">When a stop runs past free time, its claim shows up here, ready to send to dispatch.</T>
          <Gap h={12} />
          <View style={styles.rules}>
            <T v="bodyTiny" style={styles.flex}>Figured with {rulesLine(s.rules)}.</T>
            <Tappable highlight="fade" accessibilityRole="button" accessibilityLabel="Change rules" onPress={() => router.push('/rules')} hitSlop={10} give={1} style={press.hit}>
              <T v="bodyTiny" c={color.ink} style={styles.link}>Change</T>
            </Tappable>
          </View>
        </Card>
      ) : (
        <>
          {/* Same rules as Home: one figure centered on the page, small grey lines under it,
              then the one action that covers every open claim. */}
          <View style={styles.centre}>
            <Gap h={20} />
            <T v="bodySmall" c={color.sub}>
              Still owed to you
            </T>
            <Gap h={6} />
            <Text
              accessibilityRole="text"
              style={[type.displayTimer, styles.figure, { fontSize: fit(money(owed)), lineHeight: Math.round(fit(money(owed)) * 0.92) }]}
              numberOfLines={1}
            >
              {money(owed)}
            </Text>
            <Gap h={12} />
            <T v="bodySmall" c={color.sub} style={styles.centreText}>
              {open.length ? `${open.length} claim${open.length > 1 ? 's' : ''}${oldest > 1 ? ` · oldest ${oldest} days` : ''}` : 'Every claim is paid.'}
            </T>
            <Gap h={2} />
            <View style={styles.rulesLine}>
              <T v="bodySmall" c={color.sub}>{`${rulesShort(s.rules)} ·`}</T>
              <Tappable highlight="fade" accessibilityRole="button" accessibilityLabel="Change rules" onPress={() => router.push('/rules')} hitSlop={10} give={1} style={press.hit}>
                <T v="bodySmall" c={color.ink} style={styles.link}>
                  Change
                </T>
              </Tappable>
            </View>
            <Gap h={28} />
          </View>
          {open.length ? (
            <>
              {/* One check covers the whole paycheck, so it sits with the total, and says so. */}
              <Button label="Check your settlement" variant="white" onPress={() => router.push('/settlement')} />
              <Gap h={8} />
              <T v="bodySmall" c={color.sub} style={styles.centreText}>
                {`Checks all ${open.length} claim${open.length > 1 ? 's' : ''} against your paycheck at once`}
              </T>
            </>
          ) : null}
        </>
      )}
      {toFix.length ? (
        <>
          <Gap h={24} />
          <Card flagged onPress={() => router.push('/history')}>
            <T v="bodyStrong">
              {toFix.length === 1 ? `${toFix[0].place} shows a ${dur(toFix[0].leave - toFix[0].arrive)} wait` : `${toFix.length} stops ran over a day`}
            </T>
            <Gap h={4} />
            <T v="bodySmall">
              {`Did you forget to tap “I left”? ${toFix.length === 1 ? 'It’s' : 'They’re'} not in your claims until you fix when you left.`}
            </T>
          </Card>
        </>
      ) : null}
      {open.length ? (
        <>
          <Gap h={36} />
          <T v="labelSmall">Open</T>
          <Gap h={8} />
          <ListCard>{open.map((c) => <ClaimRow key={c.id} c={c} />)}</ListCard>
        </>
      ) : null}
      {paid.length ? (
        <>
          <Gap h={24} />
          <T v="labelSmall">Paid</T>
          <Gap h={8} />
          <ListCard>{paid.map((c) => <ClaimRow key={c.id} c={c} />)}</ListCard>
        </>
      ) : null}
      {s.history.length ? (
        <>
          <Gap h={16} />
          <Button label="All your stops · copy or export" variant="text" onPress={() => router.push('/history')} />
        </>
      ) : null}
    </Screen>
  );
}

/** One claim in the list. Red is only on its chip, so the claims that need you stand out. */
function ClaimRow({ c }: { c: Claim }) {
  const w = stageWords(c);
  const no = loadNo(c.load);
  return (
    <ListRow onPress={() => router.push(`/claim?id=${encodeURIComponent(c.id)}`)}>
      <View style={styles.flex}>
        <Row base>
          <T v="bodyStrong" style={styles.flex}>
            {c.load.name}
          </T>
          <T v="numberS">{money(c.stage === 'paid' ? c.owed : c.left)}</T>
        </Row>
        <T v="bodyTiny">
          {no ? `Load ${no} · ` : ''}
          {c.load.day}
        </T>
        <Gap h={10} />
        <Row style={styles.status}>
          <Chip text={w.chip} tone={w.tone} />
          <T v="bodyTiny" style={styles.flex} numberOfLines={1}>
            {w.note}
          </T>
          <ChevronRight />
        </Row>
      </View>
    </ListRow>
  );
}

/** The figure's size: Home's 84 up to seven characters ($132.50), smaller past that so a total like $1,132.50 still fits one line. */
function fit(text: string) {
  return Math.min(DISPLAY, Math.floor((DISPLAY * 7) / text.length));
}
const DISPLAY = 84;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  centre: { alignItems: 'center' },
  centreText: { textAlign: 'center' },
  figure: { color: color.ink, fontVariant: ['tabular-nums'] },
  rulesLine: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  rules: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  link: { textDecorationLine: 'underline' },
  status: { alignItems: 'center', gap: 10 },
});
