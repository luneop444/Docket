import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Linking, StyleSheet, TextInput, View } from 'react-native';
import { LOGOS } from '../../components/carrierLogos';
import { PageHead, Screen } from '../../components/Chrome';
import { EdgeLight } from '../../components/EdgeLight';
import { ChevronRight, SearchIcon } from '../../components/Icons';
import { Figure, RailList, RailRow } from '../../components/Slab';
import { Tappable } from '../../components/Tappable';
import { Gap, noFocusRing, T } from '../../components/ui';
import { rulesShort } from '../../logic/detention';
import { NATIONAL, POLICIES, searchPolicies, splitPolicies, type CompanySort, type Policy, type Source } from '../../logic/policies';
import { tick } from '../../logic/haptics';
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

/** Plate for a row's logo, and the box the logo fits in, in points. */
// 8pt of plate on every side at the most: wide wordmarks had 5 at the sides and 8 or more above.
const MARK_W = 68;
const MARK_H = 44;
const INK_W = MARK_W - 16;
const INK_H = MARK_H - 16;
/** Every logo gets about this much area, so a wide thin wordmark and a squarish badge weigh the same. */
const INK_AREA = 820;

/**
 * The company's logo on its plate (Edward, 2 Dec): drivers know carriers by the branding on the
 * trailers around them, so the logo finds a row faster than its name. It replaced a pay dial that
 * repeated the line next to it in a code nobody was taught.
 */
function CompanyMark({ name }: { name: string }) {
  const l = LOGOS[name];
  if (!l) return null;
  const s = Math.min(INK_W / l.w, INK_H / l.h, Math.sqrt(INK_AREA / (l.w * l.h)));
  const w = l.w * s;
  return (
    <View style={[styles.mark, l.plate === 'dark' && styles.markDark]}>
      <Image
        source={l.src}
        style={{ width: w, height: l.h * s, transform: [{ translateX: (l.nudge ?? 0) * (w / l.w) }] }}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}

function PolicyRow({ p }: { p: Policy }) {
  const none = p.kind === 'none';
  const { rate, rest } = splitHeadline(p.headline);
  return (
    <RailRow
      art={<CompanyMark name={p.company} />}
      plate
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
          <T v="labelSmall">{title}</T>
          <Gap h={8} />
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

/**
 * Your company's logo at its balanced size (carrierLogos: the same area for every logo), a little
 * larger on this card. A fixed 84 width made a square logo (Old Dominion) 84 tall. FedEx stays the
 * 84 by 36 it was.
 */
const LOGO_SCALE = 84 / 74;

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
          // Picked like the segmented control (Seg): white with dark text, a tick, no lime, since
          // the white chip is already the answer to the tap.
          <Tappable
            key={o.key}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            aria-checked={on}
            onPress={() => {
              if (!on) tick();
              onChange(o.key);
            }}
            highlight="none"
            style={[styles.chip, on && styles.chipOn]}
          >
            <T v="labelSmall" c={on ? color.bg : color.ink}>{o.label}</T>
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
        <View style={styles.tileTop}>
          {logo ? (
            <View style={[styles.plate, logo.plate === 'dark' && styles.markDark]}>
              <Image
                source={logo.src}
                style={{ width: logo.w * LOGO_SCALE, height: logo.h * LOGO_SCALE, transform: [{ translateX: (logo.nudge ?? 0) * LOGO_SCALE }] }}
                resizeMode="contain"
                accessibilityIgnoresInvertColors
              />
            </View>
          ) : (
            <T v="bodyStrong">{s.company ?? 'Your company'}</T>
          )}
          {/* A plain chevron, no circle (Edward, 2 Dec). White, not the rows' grey: next to the
              white logo and the 48pt rate a grey one read faint, and it's the card's only cue. */}
          <ChevronRight size={24} c={color.ink} />
        </View>
        <Gap h={18} />
        <Figure text={rate} split={rate.length - 3} style={[type.numberL, styles.tileFigure]} />
        <Gap h={4} />
        <T v="bodySmall" c={color.sub}>{`Your company · after ${freeText}, from ${s.rules.start === 'appt' ? 'appointment' : 'arrival'}`}</T>
      </Tappable>

      <Gap h={32} />
      {/* The heading says what the rows are (pay for waiting), so no line under it explaining
          that; the chevrons already say a row opens (Edward, 25 Nov). */}
      <T v="labelSmall">How other companies pay for waiting</T>
      <Gap h={8} />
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
  plate: { backgroundColor: color.logoPlate, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 },
  tileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 40 },
  tileFigure: { color: color.ink, fontVariant: ['tabular-nums'] },
  // The same field as every field on the page itself (amount, phone, the company picker's search):
  // solid graphite, no edge at rest, a 2pt ring on focus.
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
  // The segmented control's sizes and colors (44 tall, the HIG minimum), on the search field's
  // grey: slab2 is the go button on a slab, and tile was the old light your-company card.
  chip: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 22,
    borderCurve: 'continuous',
    justifyContent: 'center',
    backgroundColor: color.slab,
  },
  chipOn: { backgroundColor: color.ink },
  mark: { width: MARK_W, height: MARK_H, borderRadius: 12, borderCurve: 'continuous', backgroundColor: color.logoPlate, alignItems: 'center', justifyContent: 'center' },
  markDark: { backgroundColor: color.logoPlateDark },
  link: { color: color.sub, textDecorationLine: 'underline' },
});
