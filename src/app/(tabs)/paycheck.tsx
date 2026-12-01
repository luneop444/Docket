import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Image, StyleSheet, View } from 'react-native';
import { PageHead, Screen } from '../../components/Chrome';
import { SEAT } from '../../components/sampleCab';
import { Go, RailList, RailRow } from '../../components/Slab';
import { RollText } from '../../components/RollText';
import { ClaimArt } from '../../components/Thumbs';
import { Button, Card, Gap, press, T } from '../../components/ui';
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
  // Even one with claim history: its total would be an impossible figure (a 104h stop read as
  // $5,651.25 owed, Edward, 1 Dec). Its steps stay saved and come back once it's fixed.
  const toFix = s.history.filter((h) => tooLong(h));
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
          {/* Figma v8: the figure leads, left-aligned, cents dimmer; one quiet line under it. */}
          {/* Rolls to its new value like Today's figure when a settlement check or a paid claim
              changes it. A roll can't shrink to fit like a Text, so past 8 characters
              ($5,651.25) the size steps down to keep it on one line. */}
          <RollText
            text={money(owed)}
            label={`${money(owed)} still owed to you`}
            style={[type.displayTimer, styles.figure, money(owed).length > 8 ? { fontSize: Math.floor((72 * 8) / money(owed).length), lineHeight: Math.floor((80 * 8) / money(owed).length) } : null]}
          />
          <T v="bodySmall" c={color.sub}>
            {open.length
              ? `Still owed to you · ${open.length} open claim${open.length > 1 ? 's' : ''}${oldest > 1 ? ` · oldest ${oldest} days` : ''}`
              : 'Every claim is paid.'}
          </T>
          <View style={styles.rulesLine}>
            <T v="bodyTiny">{rulesShort(s.rules)}</T>
            <Tappable highlight="fade" accessibilityRole="button" accessibilityLabel="Change rules" onPress={() => router.push('/rules')} hitSlop={10} give={1} style={press.hit}>
              <T v="bodyTiny" c={color.ink} style={styles.link}>Change</T>
            </Tappable>
          </View>
          {open.length ? (
            <>
              <Gap h={20} />
              {/* One check covers the whole paycheck: a photo card, the whole card is the tap. */}
              <Tappable
                accessibilityRole="button"
                accessibilityLabel={`Check your settlement. Scan it and Docket checks all ${open.length} claim${open.length > 1 ? 's' : ''}.`}
                onPress={() => router.push('/settlement')}
                style={styles.photoCard}
              >
                <Image source={SEAT} style={styles.seat} resizeMode="cover" accessibilityIgnoresInvertColors />
                <LinearGradient colors={[color.photoClear, color.photoFade]} locations={[0.3, 1]} style={StyleSheet.absoluteFill} />
                <View style={styles.photoText}>
                  <View style={styles.flex}>
                    <T v="h2" c={color.ink} style={styles.photoTitle}>Got your settlement?</T>
                    <T v="bodySmall" c={color.ink}>{`Scan it and Docket checks ${open.length > 1 ? `all ${open.length} claims` : 'the claim'}`}</T>
                  </View>
                  <Go size={56} tone="white" />
                </View>
              </Tappable>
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
          <Gap h={20} />
          <T v="labelSmall">Open</T>
          <Gap h={8} />
          <RailList>{open.map((c) => <ClaimRow key={c.id} c={c} />)}</RailList>
        </>
      ) : null}
      {paid.length ? (
        <>
          <Gap h={24} />
          <T v="labelSmall">Paid</T>
          <Gap h={8} />
          <RailList>{paid.map((c) => <ClaimRow key={c.id} c={c} />)}</RailList>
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

/**
 * One claim, read like a row of Uber's ride list: the claim sheet with its stage badge (red needs
 * you, grey is waiting on them, lime is paid), the place with the amount on its right, where it
 * stands in a few words, and the day. What to do next lives on the claim, not here.
 */
function ClaimRow({ c }: { c: Claim }) {
  const w = stageWords(c);
  const no = loadNo(c.load);
  const amount = money(c.stage === 'paid' ? c.owed : c.left);
  const flag = w.tone === 'flag';
  return (
    <RailRow
      art={<ClaimArt stage={c.stage} />}
      title={c.load.name}
      figure={amount}
      figureTone={flag ? 'flag' : undefined}
      // "Paid $20.00" alone, in red, read as good news: say it's short.
      line={c.stage === 'short' && c.paid > 0 ? `Short · paid ${money(c.paid)}` : w.chip}
      lineTone={flag ? 'flag' : undefined}
      meta={no ? `${c.load.day} · Load ${no}` : c.load.day}
      accessibilityLabel={`${c.load.name}, ${amount}. ${[w.chip, w.note].filter(Boolean).join('. ')}`}
      onPress={() => router.push(`/claim?id=${encodeURIComponent(c.id)}`)}
    />
  );
}


const styles = StyleSheet.create({
  flex: { flex: 1 },
  centre: { alignItems: 'center' },
  figure: { color: color.ink, fontVariant: ['tabular-nums'], fontSize: 72, lineHeight: 80 },
  rulesLine: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  // The photo is tall; show its lower half, the seat cushion, not the window above it.
  seat: { position: 'absolute', left: 0, right: 0, width: '100%', aspectRatio: 864 / 1536, top: '-150%' },
  photoCard: { height: 200, borderRadius: 36, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: color.slab },
  photoText: { position: 'absolute', left: 22, right: 16, bottom: 18, flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  photoTitle: { fontSize: 22, lineHeight: 28 },
  rules: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  link: { textDecorationLine: 'underline' },
});
