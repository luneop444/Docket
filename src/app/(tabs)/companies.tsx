import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Linking, StyleSheet, TextInput, View } from 'react-native';
import { LOGOS } from '../../components/carrierLogos';
import { PageHead, Screen } from '../../components/Chrome';
import { EdgeLight } from '../../components/EdgeLight';
import { ChevronRight, SearchIcon } from '../../components/Icons';
import { Figure, Go, RailList, RailRow } from '../../components/Slab';
import { dialOf, PayDial } from '../../components/Thumbs';
import { Tappable } from '../../components/Tappable';
import { Gap, noFocusRing, T } from '../../components/ui';
import { rulesShort } from '../../logic/detention';
import { NATIONAL, POLICIES, searchPolicies, splitPolicies, type CompanySort, type Policy, type Source } from '../../logic/policies';
import { useStore } from '../../state/AppStore';
import { color, paidGlow, type } from '../../theme/tokens';

/** A source as a small link: the label and when it's from, opening the page. */
function SourceLink({ src }: { src: Source }) {
  return (
    <Tappable
      accessibilityRole="link"
      accessibilityLabel={`${src.label}, ${src.when}. Opens the page.`}
      onPress={() => Linking.openURL(src.url)}
      highlight="fade"
      hitSlop={6}
    >
      <T v="bodyTiny" style={styles.link}>{`${src.label} · ${src.when}`}</T>
    </Tappable>
  );
}

/** One company in the list: the name, the fact to compare, and a way in to the rest. */
/**
 * "$20/hr after 1h, guaranteed" as Uber sets a ride: the rate on the right like a price, the
 * rest as the line under the name. Headlines without a rate ("Not published") are the line.
 */
function splitHeadline(h: string): { rate?: string; rest: string } {
  const m = /^(\$[\d.,–$]+\/hr)[,\s]*(.*)$/.exec(h);
  if (!m) return { rest: h };
  const rest = m[2];
  // "$7.25–$30/hr" as "$7.25–30/hr": one $ is enough, and the range fits beside its line.
  return { rate: m[1].replace('–$', '–'), rest: rest ? rest[0].toUpperCase() + rest.slice(1) : '' };
}

function PolicyRow({ p }: { p: Policy }) {
  const none = p.kind === 'none';
  const { rate, rest } = splitHeadline(p.headline);
  return (
    <RailRow
      art={<PayDial kind={dialOf(p)} guaranteed={p.guaranteed} />}
      title={p.company}
      figure={rate}
      line={rest || p.segment}
      lineTone={none || !rest ? undefined : 'ink'}
      accessibilityLabel={`${p.company}, ${p.headline}`}
      onPress={() => router.push({ pathname: '/company-policy', params: { name: p.company } })}
    />
  );
}

function Group({ title, list }: { title?: string; list: Policy[] }) {
  if (!list.length) return null;
  return (
    <>
      <Gap h={title ? 24 : 16} />
      {title ? (
        <>
          <T v="bodyStrong">{title}</T>
          <Gap h={10} />
        </>
      ) : null}
      <RailList>
        {list.map((p) => (
          <PolicyRow key={p.company} p={p} />
        ))}
      </RailList>
    </>
  );
}

/** Width of the logo slot on your company's card, in points. */
const LOGO_SLOT = 84;
/** TEMP: card layout to render, from ?card= on web. */
const CARD: 'A' | 'B' | 'C' = typeof window !== 'undefined' && /card=([ABC])/.test(window.location?.search ?? '') ? (window.location.search.match(/card=([ABC])/)![1] as 'A' | 'B' | 'C') : 'A';

const SORTS: { key: CompanySort; label: string }[] = [
  { key: 'rate', label: 'Top rate' },
  { key: 'guaranteed', label: 'Guaranteed' },
];

/**
 * The heading over the companies that don't match the chosen chip. The matches get no heading:
 * the dark chip right above them already says what they are (Edward, 25 Nov). This one marks
 * where the order changes, so it says what those companies lack.
 */
const REST: Record<CompanySort, string> = {
  rate: 'Rate unknown',
  guaranteed: 'Not guaranteed or unknown',
};

/**
 * One choice at a time, as chips under the search (Edward, 25 Nov, layout A): both show at
 * once and the dark one says which is on. Chips, not the segmented bar, so they read as their
 * own control.
 */
function Chips({ value, onChange }: { value: CompanySort; onChange: (k: CompanySort) => void }) {
  return (
    <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Order other companies">
      {SORTS.map((o) => {
        const on = o.key === value;
        return (
          <Tappable
            key={o.key}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(o.key)}
            style={[styles.chip, on && styles.chipOn]}
          >
            <T v="bodyStrong" c={on ? color.onTile : color.ink} style={styles.chipText}>{o.label}</T>
          </Tappable>
        );
      })}
    </View>
  );
}

/**
 * Companies: only what's real (Dan, 24 Nov: no sample data). The driver's own company and the
 * rules they entered; then every other company's published waiting policy, each with its source
 * (researched 24 Nov, see logic/policies.ts), recommended first, and how that compares nationally.
 * The places they've stopped moved to Your stops. No "other drivers' reports": Docket doesn't
 * depend on drivers sharing (Edward, 30 Nov).
 */
export default function Companies() {
  const { s } = useStore();
  const [sort, setSort] = useState<CompanySort>('rate');
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const logo = s.company ? LOGOS[s.company] : undefined;
  // "$30/hr" and "2h free" from the rules, the parts rulesShort joins into one line.
  const [rateWord, afterRate] = rulesShort(s.rules).split('/hr after ');
  const rate = `${rateWord}/hr`;
  const freeText = `${afterRate.split(',')[0]} free`;
  const from = s.rules.start === 'appt' ? 'appointment' : 'arrival';
  const logoEl = logo ? (
    <View style={styles.plate}>
      <Image
        source={logo.src}
        style={{ width: LOGO_SLOT, height: LOGO_SLOT * (logo.h / logo.w), transform: [{ translateX: ((logo.nudge ?? 0) * LOGO_SLOT) / logo.w }] }}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
    </View>
  ) : null;
  const found = searchPolicies(
    POLICIES.filter((p) => p.company !== s.company),
    query,
  );
  const { top, rest } = splitPolicies(found, sort);

  return (
    <Screen tabs header={<PageHead title="Companies" />}>
      {/* The card every company below is compared with, so it's lit (Edward, 30 Nov): a dark card
          with lime light along its lower edge, in the v8 layout. The rate leads; the rest of your
          rules in one line under it, kept clear of the light. The whole card opens your rules. */}
      <Tappable
        accessibilityRole="button"
        accessibilityLabel={`Your company, ${s.company ?? 'not set'}: ${rulesShort(s.rules)}. Opens your rules.`}
        onPress={() => router.push('/rules')}
        style={[styles.tile, paidGlow?.card]}
      >
        <EdgeLight at={0.55} to={1} small />
        {CARD === 'A' ? (
          <>
            {/* A: says what it is first, then whose; the rate leads; a plain chevron. */}
            <View style={styles.tileTop}>
              <View style={styles.flex}>
                <T v="labelSmall" c={color.sub}>Your company</T>
                <Gap h={8} />
                {logoEl ?? <T v="bodyStrong">{s.company ?? 'Not set'}</T>}
              </View>
              <ChevronRight size={18} c={color.sub} />
            </View>
            <Gap h={18} />
            <Figure text={rate} split={rate.length - 3} style={[type.numberL, styles.tileFigure]} />
            <Gap h={4} />
            <T v="bodySmall" c={color.sub}>{`After ${freeText}, from ${from}`}</T>
          </>
        ) : CARD === 'B' ? (
          <>
            {/* B: both halves of the policy as equals, since the list below compares both. */}
            <View style={styles.tileTop}>
              {logoEl ?? <T v="bodyStrong">{s.company ?? 'Your company'}</T>}
              <View style={styles.rowEnd}>
                <T v="bodySmall" c={color.sub}>Your rules</T>
                <ChevronRight size={16} c={color.sub} />
              </View>
            </View>
            <Gap h={22} />
            <View style={styles.stats}>
              <View style={styles.flex}>
                <Figure text={rate} split={rate.length - 3} style={[type.numberM, styles.tileFigure]} />
                <Gap h={2} />
                <T v="bodySmall" c={color.sub}>Detention rate</T>
              </View>
              <View style={styles.statRule} />
              <View style={styles.flex}>
                <T v="numberM" c={color.ink}>{freeText.replace(' free', '')}</T>
                <Gap h={2} />
                <T v="bodySmall" c={color.sub}>{`Free, from ${from}`}</T>
              </View>
            </View>
          </>
        ) : (
          <>
            {/* C: one row, like the company rows under it, so it reads as the first of them. */}
            <View style={styles.compact}>
              {logoEl ?? <T v="bodyStrong">{s.company ?? 'Your company'}</T>}
              <View style={styles.flex}>
                <T v="labelSmall" c={color.sub}>Your company</T>
                <Figure text={rate} split={rate.length - 3} style={[type.numberM, styles.tileFigure]} />
                <T v="bodySmall" c={color.sub}>{`After ${freeText}, from ${from}`}</T>
              </View>
              <ChevronRight size={18} c={color.sub} />
            </View>
          </>
        )}
      </Tappable>

      <Gap h={32} />
      {/* The heading says what the rows are (pay for waiting), so no line under it explaining
          that; the chevrons already say a row opens (Edward, 25 Nov). */}
      <T v="bodyStrong">How other companies pay for waiting</T>
      <Gap h={12} />
      <View style={[styles.field, focused && styles.fieldFocus]}>
        <SearchIcon c={color.faint} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder="Search companies"
          placeholderTextColor={color.sub}
          autoCorrect={false}
          autoComplete="off"
          returnKeyType="search"
          style={styles.input}
          accessibilityLabel="Search other companies"
        />
      </View>
      <Gap h={10} />
      <Chips value={sort} onChange={setSort} />
      {found.length ? null : (
        <>
          <Gap h={24} />
          <T v="bodySmall">{`No company called “${query.trim()}” in Docket’s list yet.`}</T>
        </>
      )}
      <Group list={top} />
      <Group title={REST[sort]} list={rest} />
      <Gap h={12} />
      <T v="bodyTiny">{`Across the country: ${NATIONAL.line}`}</T>
      <SourceLink src={NATIONAL.source} />

    </Screen>
  );
}

const styles = StyleSheet.create({
  // Extra room at the bottom so the line under the rate sits clear of the lime light.
  tile: { padding: 20, paddingBottom: 30, borderRadius: 32, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: color.slab },
  // White behind the logo: most logos vanish on a dark card.
  plate: { backgroundColor: color.logoPlate, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6, alignSelf: 'flex-start' },
  flex: { flex: 1 },
  rowEnd: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  stats: { flexDirection: 'row', alignItems: 'flex-start', gap: 16 },
  statRule: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: color.line },
  compact: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  tileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 40 },
  tileFigure: { color: color.ink, fontVariant: ['tabular-nums'] },
  // The same field as the company picker's search: fill and a 1px edge, no lift.
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 50,
    paddingHorizontal: 16,
    borderRadius: 25,
    borderCurve: 'continuous',
    backgroundColor: color.slab,
  },
  fieldFocus: { boxShadow: `inset 0 0 0 2px ${color.ink}` },
  input: { ...type.body, fontSize: 17, flex: 1, minWidth: 0, color: color.ink, ...noFocusRing },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderCurve: 'continuous',
    justifyContent: 'center',
    backgroundColor: color.slab2,
  },
  chipOn: { backgroundColor: color.tile },
  chipText: { fontSize: 15, lineHeight: 20 },
  link: { color: color.sub, textDecorationLine: 'underline' },
});
