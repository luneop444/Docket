import { router, useLocalSearchParams } from 'expo-router';
import { Image, Linking, StyleSheet, View } from 'react-native';
import { BackBar, Screen } from '../components/Chrome';
import { LOGOS } from '../components/carrierLogos';
import { Tappable } from '../components/Tappable';
import { Card, Gap, Row, T } from '../components/ui';
import { POLICIES, staleYear, type Policy } from '../logic/policies';
import type { Rules } from '../logic/detention';
import { useStore } from '../state/AppStore';
import { color, isDark } from '../theme/tokens';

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

  const logo = LOGOS[p.company];
  const old = staleYear(p);
  const hourly = p.kind === 'hourly';
  // The big figure: hourly pay is just its rate ("$33.79/hr"); "every hour" under it said hour twice.
  const figure = hourly && p.rate != null ? `${price(p.rate)}/hr` : p.headline;
  // Hourly pay already answers free time, the rate and a customer who won't pay: no table repeating it.
  // With the comparison showing, its free time and rate aren't repeated here either.
  // Only when there's something to compare: "Not published" against your rate says nothing.
  const yours = s.company && s.company !== p.company && waitPay(p).when ? s.company : null;
  // Nothing published: the line under the name already says so; a table of "Not published" repeated it.
  const facts: [string, string][] = hourly || p.kind === 'none'
    ? []
    : [
        ...(yours
          ? []
          : ([
              ['Free time', p.freeMin != null ? hours(p.freeMin) : 'Not published'],
              ['Highest rate', p.rate != null ? `${price(p.rate)} an hour` : 'Not published'],
            ] as [string, string][])),
        ['If the customer doesn’t pay', p.guaranteed ? 'Still paid' : 'Not published'],
      ];

  return (
    <Screen header={<BackBar label="Companies" onPress={back} />}>
      {logo ? (
        <>
          {/* White behind the logo in dark mode only: most logos vanish on black. */}
          <View style={[styles.plate, logo.plate === 'dark' && { backgroundColor: color.logoPlateDark }]}>
            <Image source={logo.src} style={{ width: logo.w, height: logo.h, transform: [{ translateX: logo.nudge ?? 0 }] }} resizeMode="contain" accessibilityIgnoresInvertColors />
          </View>
          <Gap h={8} />
        </>
      ) : null}
      <T v="h2">{p.company}</T>
      <Gap h={4} />
      {/* Who it's for, once: these were two table rows. */}
      <T v="bodySmall">{p.scope ? `${p.segment} · ${p.scope}` : p.segment}</T>
      <Gap h={20} />
      {/* "Not published" in a figure size would say the line below it twice. */}
      {p.kind === 'none' ? null : (
        <>
          <T v="numberM">{figure}</T>
          <Gap h={8} />
        </>
      )}
      {/* Right under the figure, so where the rate is from (a city, a customer) sits with it. */}
      <T v="body">{p.line}</T>
      {old ? (
        <>
          <Gap h={8} />
          <T v="bodySmall" c={color.flag}>{`From ${old}. It may have changed.`}</T>
        </>
      ) : null}

      {/* What you open this page for: how an hour of waiting here compares with your company's.
          While you wait you're paid only for the wait, at your company's detention rate or here at
          the hourly rate, so the two are the same kind of pay (Edward, 1 Dec). */}
      {yours ? (
        <>
          <Gap h={24} />
          <T v="labelSmall">Waiting, compared with yours</T>
          <Gap h={8} />
          <Card>
            <Compare name={p.company} pay={waitPay(p)} />
            <View style={styles.rule} />
            <Compare name={`${yours}, yours`} pay={{ rate: `${price(s.rules.rate)}/hr`, when: `after ${hours(s.rules.free)} free` }} />
            {verdict(p, s.rules) ? (
              <>
                <View style={styles.rule} />
                <View style={styles.factRow}>
                  <T v="bodySmall" c={color.ink}>{verdict(p, s.rules)}</T>
                </View>
              </>
            ) : null}
          </Card>
        </>
      ) : null}

      {facts.length ? (
        <>
          <Gap h={24} />
          <Card>
            {facts.map(([k, v], i) => (
              <View key={k}>
                {i ? <View style={styles.rule} /> : null}
                <Row base style={styles.factRow}>
                  <T v="bodySmall" style={styles.flex}>{k}</T>
                  <T v="bodyStrong" style={styles.value}>{v}</T>
                </Row>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <Gap h={24} />
      {/* Sources as lines, not a card: a whole card for one link was more box than content. */}
      {p.sources.length ? (
        p.sources.map((src) => (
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
        ))
      ) : (
        <T v="bodySmall">No source. {p.company} hasn’t published anything on paying company drivers to wait that Docket could find.</T>
      )}
      <Gap h={8} />
      {/* What the sources can't say: pay can change with the customer a driver hauls for (J.B. Hunt
          and Ryder do). "Account" is the trade word, but read as an app account (Edward, 25 Nov). */}
      <T v="bodyTiny">Pay can change with the customer you haul for, so yours may be different.</T>
    </Screen>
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
    return { rate: `${price(p.rate)}/hr`, when: p.freeMin != null ? `after ${hours(p.freeMin)} free` : 'free time not published' };
  return { rate: 'Not published' };
}

/** One company in the comparison: its name, and on the right the rate with when it starts under it. */
function Compare({ name, pay }: { name: string; pay: { rate: string; when?: string } }) {
  return (
    <Row base style={styles.factRow}>
      <T v="bodySmall" style={styles.flex}>{name}</T>
      <View style={styles.pay}>
        <T v="bodyStrong">{pay.rate}</T>
        {pay.when ? <T v="bodyTiny">{pay.when}</T> : null}
      </View>
    </Row>
  );
}

/** One line on which pays more for waiting, only when both rates are published. */
function verdict(p: Policy, r: Rules): string | null {
  if (p.rate == null || (p.kind !== 'hourly' && p.kind !== 'detention')) return null;
  const diff = Math.round((p.rate - r.rate) * 100) / 100;
  const free = p.kind === 'hourly' ? 0 : p.freeMin;
  const rate = diff > 0 ? `${price(diff)} an hour more than yours` : diff < 0 ? `${price(-diff)} an hour less than yours` : 'The same rate as yours';
  if (free == null) return `${rate}.`;
  const freeDiff = free - r.free;
  const wait = freeDiff < 0 ? (free === 0 ? 'and no free time to wait out' : `and ${hours(-freeDiff)} less free time`) : freeDiff > 0 ? `but ${hours(freeDiff)} more free time` : 'and the same free time';
  return `${rate}, ${wait}.`;
}

const styles = StyleSheet.create({
  plate: { alignSelf: 'flex-start', backgroundColor: color.logoPlate, borderRadius: 12, padding: isDark ? 8 : 0 },
  flex: { flex: 1 },
  value: { flexShrink: 1, textAlign: 'right', maxWidth: '60%' },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: color.line },
  factRow: { paddingVertical: 12, gap: 2 },
  link: { textDecorationLine: 'underline' },
  source: { paddingVertical: 4, alignSelf: 'flex-start' },
  pay: { alignItems: 'flex-end', gap: 2 },
});
