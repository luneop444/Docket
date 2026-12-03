import { router, useLocalSearchParams } from 'expo-router';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { BackBar, Screen } from '../components/Chrome';
import { CompanyMark } from '../components/CompanyMark';
import { Tappable } from '../components/Tappable';
import { Card, Gap, T } from '../components/ui';
import { POLICIES, staleYear, type Policy } from '../logic/policies';
import type { Rules } from '../logic/detention';
import { useStore } from '../state/AppStore';
import { color, type } from '../theme/tokens';

/**
 * One other company's published policy for paying drivers to wait, opened from Companies
 * (Edward, 25 Nov: the list shows the fact to compare; the rest is here, like your own company's
 * card opens your rules). Every fact says where it's from; what isn't published says so.
 */
export default function CompanyPolicy() {
  const { name } = useLocalSearchParams<{ name?: string }>();
  const { s } = useStore();
  const p = POLICIES.find((x) => x.company === name);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/companies'));

  if (!p) {
    return (
      <Screen header={<BackBar label="Companies" onPress={back} />}>
        <T v="h2">Company not found</T>
      </Screen>
    );
  }

  const old = staleYear(p);
  const pay = waitPay(p);
  // Only when there's something to compare: "Not published" against your rate says nothing.
  const yours = s.company && s.company !== p.company && p.rate != null && pay.when ? s.company : null;
  const answer = yours ? compare(p, s.rules, yours) : null;
  // No figure to lead with (nothing published, a listing with no rate, pay that names no wait):
  // the headline leads and their own words go under it, so the details don't repeat them.
  const wordsLead = !answer && (p.rate == null || !pay.when);
  // Under a "not published" title, only what their words add: "Line haul pays $0.78 a mile", not
  // the "Nothing published on waiting" the title already says.
  const wordsLine = p.kind === 'none' ? p.line.replace(/\s*Nothing (published )?on [^.]*\./g, '').trim() : p.line;
  // What the page doesn't already say above: how the pay works in their words, the free time and
  // rate when there's no comparison to show them, and what happens when the customer won't pay.
  // When their words lead, the sentence under the headline already says all of it.
  const lineAdds = !p.line.toLowerCase().includes((pay.when ?? '').toLowerCase()) || !pay.when;
  const details: [string, string][] = wordsLead ? [] : [
    ...(lineAdds ? ([['How it’s paid', p.line]] as [string, string][]) : []),
    ...((yours || p.kind === 'none'
      ? []
      : [
          ...(p.kind === 'hourly' ? [] : ([['Free time', p.freeMin != null ? hours(p.freeMin) : 'Not published']] as [string, string][])),
          ...(p.rate == null ? ([['Rate', 'Not published']] as [string, string][]) : []),
        ]) as [string, string][]),
    ...(p.kind === 'hourly' || p.kind === 'none' ? [] : ([['If the customer doesn’t pay', p.guaranteed ? 'Still paid' : 'Not published']] as [string, string][])),
  ];

  return (
    <Screen header={<BackBar label="Companies" onPress={back} />}>
      {/* Who: the row you tapped, at the same size, so the page reads as that row opened. The
          answer below is the big type, not the name (Edward, 2 Dec: hard to scan). */}
      <View style={styles.who}>
        <CompanyMark name={p.company} />
        <View style={styles.flex}>
          <T v="bodyStrong">{p.company}</T>
          <T v="bodySmall" numberOfLines={2}>{p.scope ? `${p.segment} · ${p.scope}` : p.segment}</T>
        </View>
      </View>

      <Gap h={28} />
      {/* The answer, in one figure and one line: against yours when both rates are published,
          otherwise their own rate, otherwise what isn't published. */}
      {answer ? (
        <View accessible accessibilityLabel={`${answer.figure}${answer.unit}. ${answer.line}`}>
          {answer.unit ? <Big text={answer.figure} unit={answer.unit} /> : <T v="h2">{answer.figure}</T>}
          <Gap h={8} />
          <T v="body" c={color.sub}>{answer.line}</T>
        </View>
      ) : !wordsLead ? (
        <View accessible accessibilityLabel={`${pay.rate}. Paid ${pay.when}.`}>
          <Big text={pay.rate.replace('/hr', '')} unit="/hr" />
          <Gap h={8} />
          <T v="body" c={color.sub}>{`Paid ${pay.when}.`}</T>
        </View>
      ) : (
        <View>
          <T v="h2">{p.kind === 'none' ? 'Waiting pay not published' : p.headline}</T>
          {/* Nothing published: the title is the answer. A line under it saying so again with the
              name, then "No source found", said it three times (Edward, 3 Dec). */}
          {wordsLine ? (
            <>
              <Gap h={8} />
              <T v="body" c={color.sub}>{wordsLine}</T>
            </>
          ) : null}
        </View>
      )}
      {old ? (
        <>
          <Gap h={8} />
          <T v="bodySmall" c={color.flag}>{`From ${old}. It may have changed.`}</T>
        </>
      ) : null}

      {/* The evidence: the two side by side, so you compare across, not down a list. While you
          wait you're paid only for the wait, at your company's detention rate or here at the hourly
          rate, so the two are the same kind of pay (Edward, 1 Dec). */}
      {yours ? (
        <>
          <Gap h={24} />
          <Card style={styles.pair}>
            <Side name={p.company} pay={pay} />
            <View style={styles.split} />
            <Side name={yours} yours pay={{ rate: `${price(s.rules.rate)}/hr`, when: `after ${hours(s.rules.free)} free` }} />
          </Card>
        </>
      ) : null}

      {details.length ? (
        <>
          <Gap h={32} />
          <T v="labelSmall">Details</T>
          <Gap h={8} />
          <Card style={styles.details}>
            {details.map(([k, v], i) => (
              <View key={k}>
                {i ? <View style={styles.rule} /> : null}
                <View style={styles.detail}>
                  <T v="bodyTiny">{k}</T>
                  <T v="body" c={color.ink}>{v}</T>
                </View>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {/* Sources as lines, not a card: a whole card for one link was more box than content. No
          source and nothing published: the title already says so, so nothing more here. */}
      {p.sources.length ? (
        <>
          <Gap h={24} />
          {p.sources.map((src) => (
            <Tappable
              key={src.url}
              accessibilityRole="link"
              accessibilityLabel={`Source: ${src.label}, ${src.when}. Opens the page.`}
              onPress={() => Linking.openURL(src.url)}
              highlight="fade"
              give={1}
              style={styles.source}
            >
              <T v="bodySmall">
                {'Source: '}
                <T v="bodySmall" c={color.ink} style={styles.link}>{src.label}</T>
                {`, ${src.when.charAt(0).toLowerCase()}${src.when.slice(1)}`}
              </T>
            </Tappable>
          ))}
        </>
      ) : null}
      {/* What the sources can't say: pay can change with the customer a driver hauls for (J.B. Hunt
          and Ryder do). Only where there's pay to vary. "Account" is the trade word, but read as an
          app account (Edward, 25 Nov). */}
      {p.kind === 'none' ? null : (
        <>
          <Gap h={8} />
          <T v="bodyTiny">Pay can change with the customer you haul for, so yours may be different.</T>
        </>
      )}
    </Screen>
  );
}

/** A big figure with a small unit on the same baseline, like Today's timer: "$33.79" then "/hr". */
function Big({ text, unit }: { text: string; unit: string }) {
  return (
    <Text style={[type.numberL, styles.figure]} numberOfLines={1} adjustsFontSizeToFit>
      {text}
      <Text style={[type.numberS, styles.unit]}>{unit}</Text>
    </Text>
  );
}

/** One side of the comparison: whose, the rate, and when it starts. */
function Side({ name, pay, yours }: { name: string; pay: { rate: string; when?: string }; yours?: boolean }) {
  return (
    <View style={styles.side} accessible accessibilityLabel={`${yours ? `Yours, ${name}` : name}: ${pay.rate}, ${pay.when ?? ''}`}>
      <T v="bodyTiny" numberOfLines={2}>{yours ? `Yours · ${name}` : name}</T>
      <T v="numberS" c={color.ink}>{pay.rate}</T>
      {pay.when ? <T v="bodyTiny">{pay.when}</T> : null}
    </View>
  );
}

/** "$30" or "$33.79". */
const price = (n: number) => (Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`);

/** "1h", "1h 30m", "45m": free time as people say it ("1h 00m" read like a timer). */
const hours = (m: number) => {
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return h && mm ? `${h}h ${mm}m` : h ? `${h}h` : `${mm}m`;
};

/** What an hour of waiting pays at this company: the rate, and when it starts. */
function waitPay(p: Policy): { rate: string; when?: string } {
  if (p.kind === 'hourly') return p.rate != null ? { rate: `${price(p.rate)}/hr`, when: 'from the first minute' } : { rate: 'Hourly', when: 'rate not published' };
  if (p.kind === 'detention' && p.rate != null)
    return { rate: /^\$[\d.]+–\$[\d.]+\/hr/.test(p.headline) ? p.headline.split(',')[0].replace('–$', '–') : `${price(p.rate)}/hr`, when: p.freeMin != null ? `after ${hours(p.freeMin)} free` : 'free time not published' };
  return { rate: 'Not published' };
}

/**
 * The answer against yours, when both rates are published: the hourly difference as the figure,
 * and the free time in the line under it. Same rate: the words are the figure.
 */
function compare(p: Policy, r: Rules, yours: string): { figure: string; unit?: string; line: string } | null {
  if (p.rate == null || (p.kind !== 'hourly' && p.kind !== 'detention')) return null;
  const diff = Math.round((p.rate - r.rate) * 100) / 100;
  const free = p.kind === 'hourly' ? 0 : p.freeMin;
  // A published range ("$7.25–$30/hr, by customer") compares at its top: say so. Short, so the
  // sentence fits one line (Edward's rule, 3 Dec: a sentence never ends on a new line).
  const more = diff > 0 ? 'more' : 'less';
  const vs = p.headline.includes('–') ? `At its top rate, ${more} than ${yours}` : `${diff > 0 ? 'More' : 'Less'} than ${yours} pays you`;
  let wait = 'Free time not published.';
  if (free != null) {
    const d = free - r.free;
    wait = d < 0 ? (free === 0 ? 'No free time to wait out.' : `${hours(-d)} less free time to wait out.`) : d > 0 ? `But ${hours(d)} more free time to wait out.` : 'The same free time.';
  }
  if (diff === 0) return { figure: 'Same rate as yours', line: wait };
  return { figure: `${diff > 0 ? '+' : '−'}${price(Math.abs(diff))}`, unit: '/hr', line: `${vs}. ${wait}` };
}

const styles = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  figure: { color: color.ink, fontVariant: ['tabular-nums'] },
  unit: { color: color.unit },
  pair: { flexDirection: 'row', padding: 0 },
  // Bottom-aligned, so the rates line up across even when one name takes two lines.
  side: { flex: 1, justifyContent: 'flex-end', paddingVertical: 16, paddingHorizontal: 18, gap: 4 },
  split: { width: StyleSheet.hairlineWidth, backgroundColor: color.line, marginVertical: 16 },
  details: { paddingVertical: 4 },
  detail: { paddingVertical: 12, gap: 2 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: color.line },
  link: { textDecorationLine: 'underline' },
  source: { paddingVertical: 4, alignSelf: 'flex-start' },
});
