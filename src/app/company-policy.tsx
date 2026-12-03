import { router, useLocalSearchParams } from 'expo-router';
import { Linking, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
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
  const { name, cmp: cmpParam } = useLocalSearchParams<{ name?: string; cmp?: string }>();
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
  // MOCKUP: ?cmp=A (rate bars) | B (pay over a wait); anything else is the two columns.
  const cmp = (cmpParam ?? '').toUpperCase();
  const theirFree = p.kind === 'hourly' ? 0 : p.freeMin ?? null;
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
      {yours && (cmp === 'A' || (cmp === 'B' && theirFree == null)) ? (
        <>
          <Gap h={24} />
          <Card>
            <Bars
              rows={[
                { name: p.company, lo: lowOf(p), hi: p.rate!, rate: pay.rate, when: pay.when ?? '', on: true },
                { name: `Yours · ${yours}`, lo: s.rules.rate, hi: s.rules.rate, rate: `${price(s.rules.rate)}/hr`, when: `after ${hours(s.rules.free)} free`, on: false },
              ]}
            />
          </Card>
        </>
      ) : yours && cmp === 'B' ? (
        <>
          <Gap h={24} />
          <Card>
            <Over name={p.company} rate={p.rate!} free={theirFree!} yours={yours} myRate={s.rules.rate} myFree={s.rules.free} />
          </Card>
        </>
      ) : yours ? (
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

/** The low end of a published range ("$7.25–$30/hr"), or the rate itself. */
function lowOf(p: Policy): number {
  const m = p.headline.match(/^\$([\d.]+)–\$([\d.]+)\/hr/);
  return m ? Number(m[1]) : (p.rate ?? 0);
}

/**
 * Two bars, their rate and yours, to one scale: the longer bar pays more, seen before it's read.
 * Theirs in white (the page is about them), yours in grey. A range is drawn as the stretch it
 * covers, so "$7.25–30" can't pass for a flat $30.
 */
function Bars({ rows }: { rows: { name: string; lo: number; hi: number; rate: string; when: string; on: boolean }[] }) {
  const max = Math.max(...rows.map((r) => r.hi));
  return (
    <View style={{ gap: 18 }}>
      {rows.map((r) => (
        <View key={r.name} accessible accessibilityLabel={`${r.name}: ${r.rate}, ${r.when}`}>
          <View style={styles.barHead}>
            <T v="bodyTiny" numberOfLines={1} style={styles.flex}>{r.name}</T>
            <T v="bodyStrong" c={r.on ? color.ink : color.sub}>{r.rate}</T>
          </View>
          <Gap h={8} />
          <View style={styles.track}>
            <View style={[styles.fill, { left: `${(r.lo === r.hi ? 0 : r.lo / max) * 100}%`, width: `${((r.hi - (r.lo === r.hi ? 0 : r.lo)) / max) * 100}%`, backgroundColor: r.on ? color.ink : color.sub }]} />
          </View>
          <Gap h={6} />
          <T v="bodyTiny">{r.when}</T>
        </View>
      ))}
    </View>
  );
}

/**
 * Pay over a wait: what each pays as the hours go by, so the free time counts too. Theirs white,
 * yours grey; each line ends with what it adds up to.
 */
function Over({ name, rate, free, yours, myRate, myFree }: { name: string; rate: number; free: number; yours: string; myRate: number; myFree: number }) {
  const { width } = useWindowDimensions();
  const W = Math.min(width, 440) - 40 - 40;
  const H = 150;
  const hrs = Math.max(4, Math.ceil((Math.max(free, myFree) + 180) / 60));
  const end = (r: number, f: number) => r * Math.max(0, hrs * 60 - f) / 60;
  const top = Math.max(end(rate, free), end(myRate, myFree));
  const PAD_R = 64;
  const x = (m: number) => (m / (hrs * 60)) * (W - PAD_R);
  const y = (v: number) => H - 20 - (v / top) * (H - 36);
  const path = (r: number, f: number) => `M0 ${y(0)} L${x(f)} ${y(0)} L${x(hrs * 60)} ${y(end(r, f))}`;
  const theirs = end(rate, free);
  const mine = end(myRate, myFree);
  return (
    <View accessible accessibilityLabel={`Over a ${hrs} hour wait: ${name} pays ${money0(theirs)}, ${yours} pays you ${money0(mine)}.`}>
      <T v="bodyTiny">{`Pay for a ${hrs}-hour wait`}</T>
      <Gap h={10} />
      <Svg width={W} height={H}>
        <Line x1={0} y1={y(0)} x2={x(hrs * 60)} y2={y(0)} stroke={color.line} strokeWidth={1} />
        {Array.from({ length: hrs + 1 }, (_, h) => (
          <SvgText key={h} x={x(h * 60)} y={H - 4} fill={color.sub} fontSize={11} textAnchor={h === 0 ? 'start' : 'middle'}>{`${h}h`}</SvgText>
        ))}
        <Path d={path(myRate, myFree)} stroke={color.sub} strokeWidth={3} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        <Path d={path(rate, free)} stroke={color.ink} strokeWidth={3} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        <Circle cx={x(hrs * 60)} cy={y(mine)} r={4} fill={color.sub} />
        <Circle cx={x(hrs * 60)} cy={y(theirs)} r={4} fill={color.ink} />
        <SvgText x={x(hrs * 60) + 10} y={y(theirs) + 5} fill={color.ink} fontSize={15} fontWeight="600">{money0(theirs)}</SvgText>
        <SvgText x={x(hrs * 60) + 10} y={y(mine) + 5} fill={color.sub} fontSize={15} fontWeight="600">{money0(mine)}</SvgText>
      </Svg>
      <Gap h={10} />
      <View style={styles.legend}>
        <View style={[styles.key, { backgroundColor: color.ink }]} />
        <T v="bodyTiny" c={color.ink}>{name}</T>
        <View style={[styles.key, { backgroundColor: color.sub, marginLeft: 12 }]} />
        <T v="bodyTiny">{`Yours · ${yours}`}</T>
      </View>
    </View>
  );
}

const money0 = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;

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
  barHead: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
  track: { height: 10, borderRadius: 5, backgroundColor: color.raise2, overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, bottom: 0, borderRadius: 5 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  key: { width: 12, height: 3, borderRadius: 2 },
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
