import { router, useLocalSearchParams } from 'expo-router';
import { PaidWave } from '../components/PaidWave';
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { BackBar, PageTitle, Screen } from '../components/Chrome';
import { SettlementScan } from '../components/SettlementScan';
import { AmountCard, Figure, GlowCard, RailList, RailRow } from '../components/Slab';
import { ClaimArt } from '../components/Thumbs';
import { CameraIcon } from '../components/Icons';
import { Button, Card, Gap, T } from '../components/ui';
import { done as success, heads } from '../logic/haptics';
import { markFresh } from '../state/freshClaim';
import {
  checkEvents,
  followUpText,
  settlementDue,
  toCheck,
  shortDate,
  stageWords,
  totalEvents,
  type Claim,
  type ClaimEvent,
} from '../logic/claims';
import { money } from '../logic/format';
import { loadNo } from '../logic/sampleData';
import { AmountField } from '../components/AmountField';
import { useStore } from '../state/AppStore';
import { useClaims } from '../state/useClaims';
import { useNow } from '../state/useNow';
import { color, type } from '../theme/tokens';

/** One checked settlement: what it showed for each claim, and the claims as they were before. */
interface Result {
  label: string;
  before: Claim[];
  evs: Record<string, Extract<ClaimEvent, { k: 'check' }>>;
  /** Claims with no load number, so a scan couldn't find them. */
  unmatched: string[];
  /** The detention total typed in, when that's all that was known. */
  total: number | null;
}

/**
 * Check a settlement: scan it, or type its detention total. The answer comes first (paid,
 * or how much short), each load says what happened to it, and anything not on it carries
 * over to the next settlement by itself.
 */
/**
 * The last answer, kept outside the screen: on the web the screen can be rebuilt right after
 * a check is saved (seen 30 Nov), which lost the answer and showed the empty form again.
 * Cleared on Done, or after two minutes, so an old answer never shows on a new visit.
 */
let lastAnswer: { r: Result; at: number } | null = null;
const freshAnswer = () => (lastAnswer && Date.now() - lastAnswer.at < 120_000 ? lastAnswer.r : null);

export default function Settlement() {
  const { a } = useStore();
  const { go } = useLocalSearchParams<{ go?: 'scan' | 'type' }>();
  const claims = useClaims();
  const [typing, setTyping] = useState(go === 'type');
  const [amt, setAmt] = useState('');
  const [result, setResult] = useState<Result | null>(freshAnswer);
  // Read just now, not come back to: only the news itself plays the wave.
  const [news, setNews] = useState(false);
  const now = useNow();
  // Today asks once a settlement is due; opened from Claims, any sent claim still owed can be checked.
  const open = toCheck(claims).filter((c) => !c.demo);
  const due = settlementDue(claims, now) ?? (open.length ? { label: shortDate(now), claims: open } : null);
  const back = () => (router.canGoBack() ? router.back() : router.navigate('/today'));

  function record(r: Result) {
    lastAnswer = { r, at: Date.now() };
    setResult(r);
    setNews(true);
    a.addClaimEvents(r.evs);
    // The answer is the moment of the app (haptics.ts): success when every claim was paid,
    // a warning when one came up short or couldn't be found on the statement.
    const short = Object.entries(r.evs).some(([id, e]) => e.whole || e.got < (r.before.find((c) => c.id === id)?.left ?? 0) - 0.005);
    if (short || r.unmatched.length) heads();
    else success();
  }

  // The scan screens (capture, reading, review), for the claims due when it started.
  const [scanFor, setScanFor] = useState<{ label: string; claims: Claim[] } | null>(() => (go === 'scan' && due ? due : null));
  const scan = () => due && setScanFor(due);
  function scanned(got: Record<string, number>, unmatched: string[]) {
    if (!scanFor) return;
    const at = Date.now();
    const matched = scanFor.claims.filter((c) => !unmatched.includes(c.id));
    record({ label: scanFor.label, before: scanFor.claims, evs: asChecks(checkEvents(matched, scanFor.label, at, got)), unmatched, total: null });
    setScanFor(null);
  }

  function checkTotal() {
    if (!due) return;
    const total = parseFloat(amt);
    if (!Number.isFinite(total)) return;
    const at = Date.now();
    record({ label: due.label, before: due.claims, evs: asChecks(totalEvents(due.claims, due.label, at, total)), unmatched: [], total });
  }


  const done = () => {
    // Each claim the settlement checked lights on Claims, in the group it moved to.
    if (result) markFresh(Object.keys(result.evs));
    lastAnswer = null;
    router.navigate('/paycheck');
  };
  if (result) return <Answer r={result} claims={claims} onDone={done} news={news} />;
  if (scanFor) {
    return (
      <SettlementScan
        label={scanFor.label}
        claims={scanFor.claims}
        // Opened straight into the camera (Claims' Scan settlement, Today's payday card): closing
        // it goes back there, not to a page in between (Edward, 6 Dec).
        onCancel={() => (go === 'scan' ? back() : setScanFor(null))}
        onType={() => {
          setScanFor(null);
          setTyping(true);
        }}
        onConfirm={scanned}
      />
    );
  }

  if (!due) {
    return (
      <Screen header={<BackBar fallback="Today" onPress={back} />}>
        <T v="h2">Nothing to check</T>
        <Gap h={8} />
        <T v="bodySmall">Every sent claim is paid or was checked recently.</T>
      </Screen>
    );
  }

  const owed = due.claims.reduce((t, c) => t + c.left, 0);
  const n = due.claims.length;
  // Built from the app's own parts (Edward, 6 Dec: "ai slop"): it was a bare figure, a bare list
  // and a stock photo of a seat as the button. Now: the amount card Claims has, the claims as the
  // Claims tab's rows, and the scan as the page's white pill with the camera, typing it as the
  // fallback under it.
  return (
    <Screen header={<BackBar fallback="Today" onPress={back} />}>
      <PageTitle text="Check your settlement">
        <T v="h2">Check your settlement</T>
      </PageTitle>
      <Gap h={4} />
      <T v="bodySmall" c={color.sub}>
        Docket finds each load on it by its number.
      </T>
      <Gap h={20} />
      <AmountCard label="Looking for" amount={money(owed)} basis={`Detention on ${n} load${n > 1 ? 's' : ''}`} />
      <Gap h={24} />
      <T v="bodyStrong" accessibilityRole="header" aria-level={2}>
        {n > 1 ? 'These claims' : 'This claim'}
      </T>
      <Gap h={8} />
      <RailList>
        {due.claims.map((c) => (
          <RailRow
            key={c.id}
            art={<ClaimArt stage={c.stage} />}
            title={c.load.name}
            figure={money(c.left)}
            line={stageWords(c).chip}
            lineTone={stageWords(c).tone === 'flag' ? 'flag' : undefined}
            meta={loadNo(c.load) ? `${c.load.day} · Load ${loadNo(c.load)}` : c.load.day}
            onPress={() => router.push(`/claim?id=${encodeURIComponent(c.id)}`)}
          />
        ))}
      </RailList>
      <Gap h={28} />
      {typing ? (
        <Card>
          <T v="bodyStrong">Detention total on the settlement</T>
          <Gap h={4} />
          <T v="bodySmall">If it lists detention as one line, type that line.</T>
          <Gap h={12} />
          <AmountField value={amt} onChange={setAmt} label="Detention total on the settlement" onSubmit={checkTotal} />
          <Gap h={12} />
          <Button label="Check it" disabled={!Number.isFinite(parseFloat(amt))} onPress={checkTotal} />
        </Card>
      ) : (
        <>
          <Button label="Scan the settlement" icon={(cc) => <CameraIcon c={cc} size={18} />} onPress={scan} />
          <Button label="Type the detention total" variant="text" onPress={() => setTyping(true)} />
        </>
      )}
    </Screen>
  );
}

const asChecks = (evs: Record<string, ClaimEvent>) => evs as Record<string, Extract<ClaimEvent, { k: 'check' }>>;

/** The answer: paid, or how much short, then each load, then what to do about it. */
function Answer({ r, claims, onDone, news }: { r: Result; claims: Claim[]; onDone: () => void; news: boolean }) {
  const { s, a } = useStore();
  const rows = r.before.map((c) => ({ c, e: r.evs[c.id] }));
  const got = rows.reduce((t, x) => t + (x.e && !x.e.whole ? x.e.got : 0), 0);
  const want = r.before.reduce((t, c) => t + c.left, 0);
  const short = Math.max(0, Math.round((want - (r.total ?? got)) * 100) / 100);
  const shortIds = rows.filter((x) => x.e && (x.e.whole || x.e.got < x.c.left - 0.005)).map((x) => x.c.id);
  const partly = rows.filter((x) => x.e && !x.e.whole && x.e.got > 0 && x.e.got < x.c.left - 0.005).length;
  // Already asked and still short: the next step is payroll, in writing. Otherwise, ask.
  const now = claims.filter((c) => shortIds.includes(c.id));
  const toPayroll = now.filter((c) => c.stage === 'askedShort');
  const toAsk = now.filter((c) => c.stage === 'short');
  const ask = () => a.openClaimMessage(toAsk.map((c) => c.id), 'asked', followUpText(toAsk, s.rules, 'asked'));
  const payroll = () => a.openClaimMessage(toPayroll.map((c) => c.id), 'payroll', followUpText(toPayroll, s.rules, 'payroll'));
  const carried = r.before.some((c) => c.missed > 0);
  const owedWord = carried ? 'still owed' : 'you claimed';
  const paidText = money(r.total ?? got);
  const paidCard = (paid: boolean) => {
    const ink = paid ? color.onSignal : color.ink;
    return (
      <GlowCard tone={paid ? 'paid' : 'plain'} style={paid ? undefined : styles.unpaid}>
        <T v="bodySmall" c={paid ? ink : color.sub}>{paid ? 'Detention on this settlement' : 'Looking for'}</T>
        <Figure text={paid ? paidText : money(want)} split={(paid ? paidText : money(want)).length - 3} style={[type.numberL, styles.figureM, { color: ink }]} />
        <Gap h={4} />
        <T v="bodyStrong" c={ink}>{paid ? `All ${money(want)} ${owedWord} is paid` : `Detention on ${r.before.length} ${r.before.length === 1 ? 'load' : 'loads'}`}</T>
      </GlowCard>
    );
  };

  return (
    <Screen header={<BackBar label="Claims" onPress={onDone} />}>
      <PageTitle text={`${r.label} settlement`}>
        <T v="h2">{`${r.label} settlement`}</T>
      </PageTitle>
      <Gap h={16} />
      {/* The answer first, as every page's amount card: what's short is the figure and the lit
          card, the thing to act on (Edward, 8 Dec: it was a smaller figure in a plain card with
          the gap in a red sentence). All paid: the solid lime card. */}
      {short > 0 ? (
        <AmountCard
          label={short >= want - 0.005 ? 'Not on this settlement' : 'Short on this settlement'}
          labelColor={color.flagInk}
          short
          amount={money(short)}
          basis={short >= want - 0.005 ? `None of the ${money(want)} ${owedWord} is on it` : `Paid ${paidText} of the ${money(want)} ${owedWord}`}
        />
      ) : (
        // What the page before was looking for, in its own words, then the wave turns it into what
        // was found.
        <PaidWave k="paid" wait={450} from={news ? paidCard(false) : null}>
          {paidCard(true)}
        </PaidWave>
      )}
      <Gap h={24} />
      {/* Each claim it checked, as the rows on Claims: the sheet's badge, the place, what came. */}
      <RailList>
        {rows.map(({ c, e }) => {
          const o = outcome(c, e, r.unmatched.includes(c.id));
          const no = loadNo(c.load);
          return (
            <RailRow
              key={c.id}
              art={<ClaimArt stage={claims.find((x) => x.id === c.id)?.stage ?? c.stage} />}
              title={c.load.name}
              line={o.text}
              lineTone={o.tone}
              meta={no ? `${c.load.day} · Load ${no}` : c.load.day}
              accessibilityHint="Opens the claim"
              onPress={() => router.push(`/claim?id=${encodeURIComponent(c.id)}`)}
            />
          );
        })}
      </RailList>
      {rows.map(({ c, e }) =>
        e && !e.whole && e.got === 0 ? (
          <T key={c.id} v="bodyTiny" style={styles.note}>
            {c.missed > 0 ? `${c.load.name}: now missing from ${c.missed + 1} settlements. It stays open.` : `${c.load.name}: often just a settlement late. It carries over to the next check.`}
          </T>
        ) : r.unmatched.includes(c.id) ? (
          <T key={c.id} v="bodyTiny" style={styles.note}>{`${c.load.name} has no load number, so the scan couldn’t find it. It stays open.`}</T>
        ) : null,
      )}
      {r.total != null && short > 0 && r.before.length > 1 ? (
        <T v="bodyTiny" style={[styles.note, styles.ruleTop]}>The total doesn’t say which loads were left out, so all of them stay open.</T>
      ) : null}
      <Gap h={24} />
      {short > 0 && now.length ? (
        <>
          {toPayroll.length ? (
            <>
              <Button label="Write to payroll" onPress={payroll} />
              <Gap h={8} />
              <T v="bodyTiny" style={styles.center}>
                Still unpaid after you asked. In writing, it’s on record.
              </T>
              <Gap h={16} />
            </>
          ) : null}
          {toAsk.length ? (
            <>
              {/* The card above already says how much and why; the button just says what it does
                  (Edward, 8 Dec: the amount twice and a sentence under it, too many words). */}
              <Button label="Ask your fleet manager" variant={toPayroll.length ? 'white' : 'primary'} onPress={ask} />
              {partly ? null : (
                <>
                  <Gap h={8} />
                  <T v="bodyTiny" style={styles.center}>
                    Or wait. It’s checked again next settlement.
                  </T>
                </>
              )}
              <Gap h={8} />
            </>
          ) : null}
          <Button label="Done" variant="text" onPress={onDone} />
        </>
      ) : (
        <Button label="Done" onPress={onDone} />
      )}
    </Screen>
  );
}

/** What the settlement did for one claim, in the words and tone the Claims rows use. */
function outcome(c: Claim, e: Extract<ClaimEvent, { k: 'check' }> | undefined, unmatched: boolean): { text: string; tone?: 'flag' | 'lime' } {
  if (unmatched || !e) return { text: 'Not found' };
  if (e.whole) return { text: 'Not confirmed' };
  if (e.got >= c.left - 0.005) return { text: `Paid ${money(e.got)}`, tone: 'lime' };
  if (e.got > 0) return { text: `Short · paid ${money(e.got)}`, tone: 'flag' };
  return { text: 'Not on it', tone: 'flag' };
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  figure: { color: color.ink, fontVariant: ['tabular-nums'], fontSize: 64, lineHeight: 72 },
  // The same size as the solid lime card it turns into.
  unpaid: { paddingBottom: 20 },
  figureM: { fontVariant: ['tabular-nums'], marginTop: 2 },
  ruleTop: { borderTopWidth: 1, borderTopColor: color.line },
  loadLine: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  loadRow: { paddingVertical: 12, gap: 4 },
  note: { paddingTop: 12 },
});
