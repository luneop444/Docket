import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Easing, Linking, Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { BackBar, PageTitle, Screen } from '../components/Chrome';
import { CompanyMark } from '../components/CompanyMark';
import { GlassMenu } from '../components/Slab';
import { Tappable } from '../components/Tappable';
import { Card, Gap, T } from '../components/ui';
import { holdPictures } from '../components/motionHold';
import { useReduceMotion } from '../components/stepMotion';
import { POLICIES, staleYear, type Policy } from '../logic/policies';
import type { Rules } from '../logic/detention';
import { durShort } from '../logic/format';
import { usualWait } from '../logic/history';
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
      <Screen header={<BackBar fallback="Companies" onPress={back} />}>
        <T v="h2">Company not found</T>
      </Screen>
    );
  }

  const old = staleYear(p);
  const pay = waitPay(p);
  // Only when there's something to compare: "Not published" against your rate says nothing.
  const yours = s.company && s.company !== p.company && p.rate != null && pay.when ? s.company : null;
  // The wait the comparison is for: your usual one, or an example when you've logged none.
  const usual = usualWait(s.history);
  const wait = usual ?? EXAMPLE_WAIT;
  const answer = yours ? compare(p, s.rules, yours) : null;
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
    ...((answer || p.kind === 'none'
      ? []
      : [
          ...(p.kind === 'hourly' ? [] : ([['Free time', p.freeMin != null ? hours(p.freeMin) : 'Not published']] as [string, string][])),
          ...(p.rate == null ? ([['Rate', 'Not published']] as [string, string][]) : []),
        ]) as [string, string][]),
    ...(p.kind === 'hourly' || p.kind === 'none' ? [] : ([['If the customer doesn’t pay', p.guaranteed ? 'Still paid' : 'Not published']] as [string, string][])),
  ];

  return (
    <Screen header={<BackBar fallback="Companies" onPress={back} />}>
      {/* Who: the row you tapped, at the same size, so the page reads as that row opened. The
          answer below is the big type, not the name (Edward, 2 Dec: hard to scan). */}
      <PageTitle text={p.company} style={styles.who}>
        <CompanyMark name={p.company} />
        <View style={styles.flex}>
          <T v="bodyStrong">{p.company}</T>
          <T v="bodySmall" numberOfLines={2}>{p.scope ? `${p.segment} · ${p.scope}` : p.segment}</T>
        </View>
      </PageTitle>

      <Gap h={28} />
      {/* The answer, in one figure and one line: against yours when both rates are published,
          otherwise their own rate, otherwise what isn't published. */}
      {answer ? (
        <View accessible accessibilityLabel={`${answer.figure}${answer.unit ?? ''}. ${answer.line}`}>
          {answer.tone ? <Big text={answer.figure} unit={answer.unit} tone={answer.tone} /> : <T v="h2">{answer.figure}</T>}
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
      {/* What the rates come to: what each pays as the wait goes on, so free time counts too. A
          lower rate with no free time can still pay you more for a short wait (Giant Eagle). */}
      {answer && theirFree != null ? (
        <>
          <Gap h={24} />
          <Card>
            <Over
              name={p.company}
              rate={p.rate!}
              rateText={pay.rate}
              when={pay.when ?? ''}
              free={theirFree}
              yours={yours!}
              myRate={s.rules.rate}
              myFree={s.rules.free}
              wait={wait}
              example={usual == null}
            />
          </Card>
        </>
      ) : null}

      {details.length ? (
        <>
          <Gap h={32} />
          <T v="bodyStrong">Details</T>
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
    </Screen>
  );
}

/**
 * The big figure: lime when they'd pay you more, red when less (Edward, 3 Dec). The sign and the
 * line under it say it too, so the colour is never the only cue.
 */
function Big({ text, unit, tone }: { text: string; unit?: string; tone?: 'up' | 'down' }) {
  return (
    <Text style={[type.numberL, styles.figure, tone && { color: tone === 'up' ? color.signal : color.flag }]} numberOfLines={1} adjustsFontSizeToFit>
      {text}
      {unit ? <Text style={[type.numberS, styles.unit]}>{unit}</Text> : null}
    </Text>
  );
}

/** Pay for a wait of `m` minutes at `rate`/hr after `free` minutes. */
const payFor = (rate: number, free: number, m: number) => (rate * Math.max(0, m - free)) / 60;
/** With no stops logged, the comparison is for an example wait, and says so. */
const EXAMPLE_WAIT = 180;
/** Your line: the dim unit grey, 3.1:1 on the card (lines need 3:1), well apart from their white. */
const MINE = color.unit;
/** Review only (?head=a|b|c|d). */
const HEAD = (typeof window !== 'undefined' && !!window.location && new URLSearchParams(window.location.search).get('head')) || 'a';
const web = Platform.OS === 'web';
/** "$90" */
const money0 = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;

/** The minute the two lines cross after both start paying: one pays more before it, the other after. */
function crossing(r1: number, f1: number, r2: number, f2: number): number | null {
  if (r1 === r2) return null;
  const t = (r1 * f1 - r2 * f2) / (r1 - r2);
  return t > Math.max(f1, f2) ? t : null;
}

/**
 * The chart's weights (Edward, 7 Dec, after a Wealthsimple chart): fine lines and small solid
 * dots. No halo on a dot: the only glow in Docket is the edge light on a page's most important
 * card (Edward, 2 Dec, took it off the timeline's current node too). The legend keys take the
 * line's weight.
 */
const STROKE = 1.5;
const HAIR = 1;
const DOT = 3.5;
const GROW_MS = 1400;
const RING_MS = 200;

/** Ease in-out cubic, and the time at which it reaches f: when the drawing line reaches your wait. */
const ease = Easing.bezier(0.65, 0, 0.35, 1);
const timeAt = (f: number) => (f <= 0 ? 0 : f >= 1 ? 1 : f < 0.5 ? Math.cbrt(f / 4) : 1 - Math.cbrt(2 * (1 - f)) / 2);

/**
 * The lines draw in from the left on first show: a window over them widens to the right (two
 * transforms, one sliding the window and one holding its content still, so nothing is laid out
 * per frame). The rings come in as the lines reach your wait. Shown at once with Reduce Motion.
 */
function Grow({ width, at, rings, children }: { width: number; at: number; rings: React.ReactNode; children: React.ReactNode }) {
  const reduce = useReduceMotion();
  const go = useLanded();
  const ringDelay = Math.max(0, Math.round(timeAt(at) * GROW_MS) - RING_MS / 2);
  const [p] = useState(() => new Animated.Value(reduce ? 1 : 0));
  const [r] = useState(() => new Animated.Value(reduce ? 1 : 0));
  useEffect(() => {
    if (reduce || !go) return;
    holdPictures(GROW_MS + 500);
    if (web) return;
    const a = Animated.parallel([
      Animated.timing(p, { toValue: 1, duration: GROW_MS, easing: ease, useNativeDriver: true }),
      Animated.timing(r, { toValue: 1, delay: ringDelay, duration: RING_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]);
    a.start();
    return () => a.stop();
    // Once, when the page lands: switching lines or resizing doesn't draw them again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [go]);
  if (web) {
    // Before the page lands the lines wait out of sight; then the keyframes run once.
    const wait = !reduce && !go;
    const run = !reduce && go;
    return (
      <>
        <View style={[styles.growWindow, { width }, wait && styles.hidden, run && styles.growIn]}>
          <View style={[StyleSheet.absoluteFill, run && styles.growHold]}>{children}</View>
        </View>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, wait && styles.hidden, run && styles.ringIn, run && ({ animationDelay: `${ringDelay}ms` } as object)]}>{rings}</View>
      </>
    );
  }
  return (
    <>
      <Animated.View style={[styles.growWindow, { width, transform: [{ translateX: p.interpolate({ inputRange: [0, 1], outputRange: [-width, 0] }) }] }]}>
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: p.interpolate({ inputRange: [0, 1], outputRange: [width, 0] }) }] }]}>{children}</Animated.View>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: r }]}>{rings}</Animated.View>
    </>
  );
}

/**
 * Whether the page has finished sliding in: drawn during the push, most of the line went by
 * while the page was still moving. A page shown without a push (Reduce Motion, a cut) never
 * gets the event, so it goes after the push's length anyway.
 */
function useLanded() {
  const nav = useNavigation();
  const [landed, setLanded] = useState(false);
  useEffect(() => {
    const off = nav.addListener('transitionEnd' as never, () => setLanded(true));
    const t = setTimeout(() => setLanded(true), 650);
    return () => {
      off();
      clearTimeout(t);
    };
  }, [nav]);
  return landed;
}

/**
 * Pay over a wait (Edward, 3 Dec, option B): what each pays as the hours go by, theirs white and
 * yours grey, your usual wait marked and both amounts at it. Where the lines cross, the line under
 * the chart says which pays more past that point, since a rate alone can't.
 */
function Over({
  name,
  rate,
  rateText,
  when,
  free,
  yours,
  myRate,
  myFree,
  wait,
  example,
}: {
  name: string;
  rate: number;
  rateText: string;
  when: string;
  free: number;
  yours: string;
  myRate: number;
  myFree: number;
  wait: number;
  example: boolean;
}) {
  // The card's own inner width, measured: a guess from the screen ran the lines into its edge.
  const [W, setW] = useState(0);
  const H = 168;
  const cross = crossing(rate, free, myRate, myFree);
  // Long enough for the marked wait, both free times running out, and a crossing nearby.
  const need = Math.max(4, Math.ceil(Math.max(wait * 1.5, Math.max(free, myFree) + 120, cross != null && cross < 600 ? cross + 60 : 0) / 60));
  const span = need * 60;
  // Both lines, or one alone (Edward, 6 Dec: to see each exactly).
  // Alone, the scale fits that line, so its gridlines read it closely.
  const [view, setView] = useState<'both' | 'theirs' | 'mine'>('both');
  const showTheirs = view !== 'mine';
  const showMine = view !== 'theirs';
  // No scale (Edward, 7 Dec, a cleaner reference): the amounts that matter, at your wait, are in
  // the table under the chart, and a scale only repeated them. The top fits the lines shown.
  const top = Math.max(showTheirs ? payFor(rate, free, span) : 0, showMine ? payFor(myRate, myFree, span) : 0);
  const plot = W;
  const x = (m: number) => (m / span) * plot;
  const y = (v: number) => H - STROKE - (v / top) * (H - 16);
  const line = (r: number, f: number) => `M0 ${y(0)} L${x(f)} ${y(0)} L${x(span)} ${y(payFor(r, f, span))}`;
  // Their line fades to the baseline in its own colour; yours stays a bare line, so the two
  // don't muddy each other where they cross.
  const area = (r: number, f: number) => `${line(r, f)} L${x(span)} ${y(0)} Z`;
  const theirs = payFor(rate, free, wait);
  const mine = payFor(myRate, myFree, wait);
  // Their line carries the verdict for your usual wait, like the big number: lime when they'd pay
  // you more, red when less (Edward, 3 Dec). Yours stays grey.
  const best = Math.round(theirs) > Math.round(mine) ? 'theirs' : Math.round(mine) > Math.round(theirs) ? 'mine' : null;
  const theirC = best === 'theirs' ? color.signal : best === 'mine' ? color.flag : color.ink;
  const mineC = MINE;
  const waitWords = `${example ? 'an example' : 'your usual'} ${durShort(Math.round(wait))} wait`;
  const later = cross != null ? (rate > myRate ? name : 'yours') : null;
  return (
    <View>
      <View style={styles.chartHead}>
        {HEAD === 'b' ? (
          <Text numberOfLines={1} style={[type.labelSmall, styles.flex, { color: color.sub }]}>{example ? `Pay for an example ${durShort(Math.round(wait))} wait` : `Pay for your usual wait, ${durShort(Math.round(wait))}`}</Text>
        ) : HEAD === 'c' ? (
          <Text numberOfLines={1} style={[type.labelSmall, styles.flex, { color: color.sub }]}>
            {example ? 'Example wait ' : 'Your usual wait '}
            <Text style={{ color: color.ink }}>{durShort(Math.round(wait))}</Text>
          </Text>
        ) : HEAD === 'd' ? (
          <Text numberOfLines={1} style={[type.labelSmall, styles.flex, { color: color.sub }]}>{`Pay at ${durShort(Math.round(wait))}`}</Text>
        ) : (
          <T v="bodyTiny" style={styles.flex}>{example ? `Pay for an example ${durShort(Math.round(wait))} wait` : `Pay for your usual wait, ${durShort(Math.round(wait))}`}</T>
        )}
        {/* A menu, top right: every view listed when open, nothing more on the card when shut. */}
        <GlassMenu
          name="Lines on the chart"
          value={view}
          onChange={setView}
          options={[
            { k: 'both', label: 'Both' },
            { k: 'theirs', label: name },
            { k: 'mine', label: 'Yours' },
          ]}
        />
      </View>
      <Gap h={10} />
      <View
        accessible
        accessibilityLabel={`For ${waitWords}: ${[showTheirs && `${name} pays ${money0(theirs)}`, showMine && `${yours} pays you ${money0(mine)}`].filter(Boolean).join(', ')}.`}
        onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))}
        // To the card's edges: pay keeps growing past the hours shown, so the lines run off it.
        style={[styles.bleed, { height: H }]}
      >
        {W ? (
          // The lines draw in from 0h once the page lands; the dots and their drop lines come in
          // as they reach your wait (Edward, 7 Dec: the opening of his Pinterest reference).
          <Grow width={W} at={x(wait) / W} rings={
            <Svg width={W} height={H}>
              <Defs>
                <LinearGradient id="drop" x1="0" y1={y(Math.max(showTheirs ? theirs : 0, showMine ? mine : 0))} x2="0" y2={H} gradientUnits="userSpaceOnUse">
                  <Stop offset="0" stopColor={color.sub} stopOpacity={0.7} />
                  <Stop offset="1" stopColor={color.sub} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              {/* Your usual wait: a line dropping from the higher dot, fading out toward the bottom. */}
              <Rect x={x(wait) - HAIR / 2} y={y(Math.max(showTheirs ? theirs : 0, showMine ? mine : 0))} width={HAIR} height={H - y(Math.max(showTheirs ? theirs : 0, showMine ? mine : 0))} fill="url(#drop)" />
              {showMine ? <Circle cx={x(wait)} cy={y(mine)} r={DOT} fill={mineC} /> : null}
              {showTheirs ? <Circle cx={x(wait)} cy={y(theirs)} r={DOT} fill={theirC} /> : null}
            </Svg>
          }>
            <Svg width={W} height={H}>
              <Defs>
                <LinearGradient id="theirFill" x1="0" y1={y(top)} x2="0" y2={y(0)} gradientUnits="userSpaceOnUse">
                  <Stop offset="0" stopColor={theirC} stopOpacity={best ? 0.34 : 0.14} />
                  <Stop offset="1" stopColor={theirC} stopOpacity={0} />
                </LinearGradient>
                <LinearGradient id="mineFill" x1="0" y1={y(top)} x2="0" y2={y(0)} gradientUnits="userSpaceOnUse">
                  <Stop offset="0" stopColor={mineC} stopOpacity={0.3} />
                  <Stop offset="1" stopColor={mineC} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              {/* Your line gets its own fill only when it's alone; together they'd muddy where they cross. */}
              {showTheirs ? <Path d={area(rate, free)} fill="url(#theirFill)" /> : <Path d={area(myRate, myFree)} fill="url(#mineFill)" />}
              {/* Both solid, one weight (Edward, 7 Dec: mixed weights and the dashes read as
                  slop). Told apart by brightness, not hue alone: lime or white against grey. */}
              {showMine ? <Path d={line(myRate, myFree)} stroke={mineC} strokeWidth={STROKE} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : null}
              {showTheirs ? <Path d={line(rate, free)} stroke={theirC} strokeWidth={STROKE} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : null}
            </Svg>
          </Grow>
        ) : null}
      </View>
      <Gap h={14} />
      {/* The amounts at your usual wait sit here, as a table, not on the chart: on it they sat on
          the lines and needed an outline (Edward, 3 Dec). */}
      {/* The row for a line that's off fades back, so the key matches the chart; its amount stays readable. */}
      {/* Scannable as a table (Edward, 7 Dec): who in bold, what they pay at your wait large on
          the right, and the rule that makes it small under the name, not one long line. */}
      <View style={[styles.legend, !showTheirs && styles.off]}>
        <View style={[styles.key, { backgroundColor: theirC }]} />
        <View style={styles.flex}>
          <T v="bodyStrong" c={color.ink} numberOfLines={1}>{name}</T>
          <T v="bodyTiny">{`${rateText} ${when}`}</T>
        </View>
        <Text style={[type.numberS, styles.amount, { color: theirC }]}>{money0(theirs)}</Text>
      </View>
      <Gap h={14} />
      <View style={[styles.legend, !showMine && styles.off]}>
        <View style={[styles.key, { backgroundColor: mineC }]} />
        <View style={styles.flex}>
          <T v="bodyStrong" c={color.ink}>Yours</T>
          <T v="bodyTiny">{`${price(myRate)}/hr after ${hours(myFree)} free`}</T>
        </View>
        <Text style={[type.numberS, styles.amount, { color: color.ink }]}>{money0(mine)}</Text>
      </View>
      {cross != null && view === 'both' ? (
        <>
          <Gap h={12} />
          <T v="bodySmall">{`For waits over ${durShort(Math.round(cross))}, ${later} pays more.`}</T>
        </>
      ) : null}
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
 * The answer against yours: the hourly difference (Edward, 3 Dec: per hour, not a total for a
 * wait), lime when their rate is higher and red when lower, and the free time in the line under
 * it. The chart below shows what that comes to for your usual wait. A published range compares at
 * its top, and says so.
 */
function compare(p: Policy, r: Rules, yours: string): { figure: string; unit?: string; tone?: 'up' | 'down'; line: string } | null {
  if (p.rate == null || (p.kind !== 'hourly' && p.kind !== 'detention')) return null;
  const diff = Math.round((p.rate - r.rate) * 100) / 100;
  const free = p.kind === 'hourly' ? 0 : p.freeMin;
  // One line: what the figure is against, with your rate so the sum checks at a glance. "More"
  // and the free time went (Edward, 3 Dec): the sign and colour say more, the chart shows the
  // free time. Only with no chart (their free time unpublished) does the free time stay here.
  const top = p.headline.includes('–') ? ', at its top rate' : '';
  const base = `vs. your ${price(r.rate)}/hr at ${yours}${top}`;
  const unknown = free == null ? '. Free time not published.' : '';
  if (diff === 0) return { figure: 'Same rate as yours', line: `${price(r.rate)}/hr at ${yours}${top}${unknown}` };
  return { figure: `${diff > 0 ? '+' : '−'}${price(Math.abs(diff))}`, unit: '/hr', tone: diff > 0 ? 'up' : 'down', line: `${base}${unknown}` };
}

const styles = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  amount: { fontVariant: ['tabular-nums'] },
  off: { opacity: 0.4 },
  bleed: { marginHorizontal: -20 },
  growWindow: { position: 'absolute', left: 0, top: 0, bottom: 0, overflow: 'hidden' },
  hidden: { opacity: 0 },
  growIn: {
    animationKeyframes: [{ '0%': { transform: 'translateX(-100%)' }, '100%': { transform: 'translateX(0%)' } }],
    animationDuration: `${GROW_MS}ms`,
    animationTimingFunction: 'cubic-bezier(0.65, 0, 0.35, 1)',
    animationFillMode: 'both',
  } as object,
  growHold: {
    animationKeyframes: [{ '0%': { transform: 'translateX(100%)' }, '100%': { transform: 'translateX(0%)' } }],
    animationDuration: `${GROW_MS}ms`,
    animationTimingFunction: 'cubic-bezier(0.65, 0, 0.35, 1)',
    animationFillMode: 'both',
  } as object,
  ringIn: {
    animationKeyframes: [{ '0%': { opacity: 0 }, '100%': { opacity: 1 } }],
    animationDuration: `${RING_MS}ms`,
    animationTimingFunction: 'ease-out',
    animationFillMode: 'both',
  } as object,
  chartHead: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 32 },
  key: { width: 16, height: STROKE, borderRadius: STROKE / 2 },
  figure: { color: color.ink, fontVariant: ['tabular-nums'] },
  // Sub, not the unit grey: at 20px the unit grey was 4.10:1 on the page (WCAG 1.4.3 needs 4.5).
  unit: { color: color.sub },
  details: { paddingVertical: 4 },
  detail: { paddingVertical: 12, gap: 2 },
  rule: { height: 1, backgroundColor: color.line },
  link: { textDecorationLine: 'underline' },
  source: { paddingVertical: 4, alignSelf: 'flex-start' },
});
