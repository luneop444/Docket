import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Image, Linking, Platform, StyleSheet, TextInput, View } from 'react-native';
import { LOGOS } from '../../components/carrierLogos';
import { PageHead, Screen } from '../../components/Chrome';
import { CompanyMark } from '../../components/CompanyMark';
import { EdgeLight } from '../../components/EdgeLight';
import { useReduceMotion } from '../../components/stepMotion';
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

function PolicyRow({ p }: { p: Policy }) {
  const none = p.kind === 'none';
  const { rate, rest } = splitHeadline(p.headline);
  return (
    <RailRow
      art={<CompanyMark name={p.company} />}
      plate
      // The short name, as the onboarding tiles use it: the full one wrapped to two lines
      // ('J.B. Hunt / Transport'), so its row stood taller than the rest (Edward, 6 Dec).
      title={LOGOS[p.company]?.list ?? LOGOS[p.company]?.short ?? p.company}
      figure={rate}
      line={rest || p.segment}
      lineTone={none || !rest ? undefined : 'ink'}
      accessibilityHint="Opens its waiting pay"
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
/** Review only (?card=a|b|c|d): layouts of the Your company card. */
const CARD = (typeof window !== 'undefined' && !!window.location && new URLSearchParams(window.location.search).get('card')) || 'a';
const MID = CARD !== 'a';
/** Review only (?txt=a|b|c): the text under the logo. */
const TXT = (typeof window !== 'undefined' && !!window.location && new URLSearchParams(window.location.search).get('txt')) || 'a';
const EVEN = TXT !== 'a';
const LABEL_GAP = Number((typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('lg')) ?? 0) || 0;
const DETAIL_GAP = Number((typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('dg')) ?? 0) || 0;
const SMALL = CARD === 'c' || CARD === 'd';

/** Review only: structurally different layouts of the Your company card (?txt=d|e|f). */
function MoreLayouts({ kind, plate, rateWord, freeText, from, company }: { kind: string; plate: (k: number) => ReactNode; rateWord: string; freeText: string; from: string; company?: string }) {
  const chevMid = (
    <View pointerEvents="none" style={{ position: 'absolute', right: 0, top: 0, bottom: 0, justifyContent: 'center' }}>
      <ChevronRight size={24} c={color.ink} />
    </View>
  );
  if (kind === 'd') {
    // The rules beside the rate, in the room on its right.
    return (
      <View>
        <View style={styles.tileTop}>
          {plate(0.75)}
          <ChevronRight size={24} c={color.ink} />
        </View>
        <Gap h={18} />
        <T v="bodySmall" c={color.sub} style={{ marginBottom: 5 }}>Your company</T>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <Figure text={rateWord} unit="/hr" style={[type.numberL, styles.tileFigure]} />
          <View style={{ alignItems: 'flex-end', marginBottom: 2 }}>
            <T v="bodySmall" c={color.ink}>{freeText}</T>
            <T v="bodySmall" c={color.sub}>{`from ${from}`}</T>
          </View>
        </View>
      </View>
    );
  }
  if (kind === 'e') {
    // Two figures, the two things that set what you're paid: the rate, and the free time.
    const [n, u] = freeText.split(' ')[0].match(/^(\d+)(\D.*)$/)?.slice(1) ?? [freeText, ''];
    return (
      <View>
        <View style={styles.tileTop}>
          {plate(0.75)}
        </View>
        <Gap h={18} />
        <View style={{ flexDirection: 'row', gap: 32, paddingRight: 32 }}>
          <View>
            <T v="bodySmall" c={color.sub} style={{ marginBottom: 5 }}>Rate</T>
            <Figure text={rateWord} unit="/hr" style={[type.numberL, styles.tileFigure]} />
          </View>
          <View>
            <T v="bodySmall" c={color.sub} style={{ marginBottom: 5 }}>{`Free from ${from}`}</T>
            <Figure text={n} unit={u} style={[type.numberL, styles.tileFigure]} />
          </View>
          {chevMid}
        </View>
      </View>
    );
  }
  if (kind === 'l') {
    // "Your company" is the section's heading, outside the card (as "Other companies" is):
    // in here, the logo, the rate and the rules.
    return (
      <View>
        {/* The same 68 × 44 plate as each row below and the top of a company's page (CompanyMark),
            so yours reads as one of them; the name stands in when there's no logo. */}
        <View style={{ alignSelf: 'flex-start' }}>{company && LOGOS[company] ? <CompanyMark name={company} /> : plate(0.6)}</View>
        <Gap h={14} />
        <Figure text={rateWord} unit="/hr" style={[type.numberL, styles.tileFigure]} />
        <Gap h={2} />
        <T v="bodySmall" c={color.sub}>{`${freeText} from ${from}`}</T>
        {chevMid}
      </View>
    );
  }
  if (kind === 'k') {
    // Who, as one group (the logo and what it is to you), then the terms as another.
    return (
      <View>
        <View style={{ alignSelf: 'flex-start' }}>{plate(0.75)}</View>
        <T v="bodySmall" c={color.sub} style={{ marginTop: 6 }}>Your company</T>
        <Gap h={16} />
        <Figure text={rateWord} unit="/hr" style={[type.numberL, styles.tileFigure]} />
        <Gap h={2} />
        <T v="bodySmall" c={color.sub}>{`${freeText} from ${from}`}</T>
        {chevMid}
      </View>
    );
  }
  if (kind === 'g') {
    // Centred, as Today's hero: label, figure, detail on one axis; the logo above.
    return (
      <View style={{ alignItems: 'center' }}>
        {plate(0.75)}
        <Gap h={16} />
        <T v="bodySmall" c={color.sub} style={{ marginBottom: 5 }}>Your company</T>
        <View style={{ alignSelf: 'center' }}>
          <Figure text={rateWord} unit="/hr" style={[type.numberL, styles.tileFigure]} />
        </View>
        <Gap h={2} />
        <T v="bodySmall" c={color.sub}>{`${freeText} from ${from}`}</T>
      </View>
    );
  }
  if (kind === 'h') {
    // The rate first, alone at the top; who and the rules together as the card's foot.
    return (
      <View>
        <T v="bodySmall" c={color.sub} style={{ marginBottom: 5 }}>Your company</T>
        <Figure text={rateWord} unit="/hr" style={[type.numberL, styles.tileFigure]} />
        <Gap h={20} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {plate(0.5)}
          <T v="bodySmall" c={color.sub}>{`${freeText} from ${from}`}</T>
        </View>
        {chevMid}
      </View>
    );
  }
  if (kind === 'i') {
    // A row, as the companies below it are, made big: words on the left, the logo on the right.
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <T v="bodySmall" c={color.sub} style={{ marginBottom: 5 }}>Your company</T>
          <Figure text={rateWord} unit="/hr" style={[type.numberL, styles.tileFigure]} />
          <Gap h={2} />
          <T v="bodySmall" c={color.sub}>{`${freeText} from ${from}`}</T>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {plate(0.75)}
          <ChevronRight size={24} c={color.ink} />
        </View>
      </View>
    );
  }
  if (kind === 'j') {
    // A sentence, set large: the rule the way you'd say it.
    return (
      <View style={{ paddingRight: 32 }}>
        <View style={{ alignSelf: 'flex-start' }}>{plate(0.6)}</View>
        <Gap h={16} />
        <T v="h2" c={color.ink}>
          {`Pays ${rateWord}/hr after ${freeText.replace(' free', '')} free`}
        </T>
        <Gap h={4} />
        <T v="bodySmall" c={color.sub}>{`Your company · free time from ${from}`}</T>
        {chevMid}
      </View>
    );
  }
  // f: the logo as the label's mark, so the card is one block: label, number, detail.
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }}>
        {plate(0.5)}
        <T v="bodySmall" c={color.sub}>Your company</T>
      </View>
      <Figure text={rateWord} unit="/hr" style={[type.numberL, styles.tileFigure]} />
      <Gap h={2} />
      <T v="bodySmall" c={color.sub}>{`${freeText} from ${from}`}</T>
      {chevMid}
    </View>
  );
}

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

const NATIVE = Platform.OS !== 'web';
/** The white crossfading between chips, and the list going out and coming back. */
const CHIP_MS = 160;
const OUT_MS = 90;
const IN_MS = 220;

/**
 * One choice at a time, as chips under the search (Edward, 25 Nov, layout A): both show at
 * once and the white one says which is on. Chips, not the segmented bar, so they read as their
 * own control. Switching, the white crossfades from one chip to the other and the labels turn
 * with it (Edward, 3 Dec). Not a pill sliding between them: the chips are separate shapes, and a
 * pill crossing the gap is the motion the segmented control dropped for the same reason.
 */
function Chips({ value, onChange }: { value: CompanySort; onChange: (k: CompanySort) => void }) {
  return (
    <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Order other companies">
      {SORTS.map((o) => (
        <Chip key={o.key} label={o.label} on={o.key === value} onPress={() => onChange(o.key)} />
      ))}
    </View>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const reduce = useReduceMotion();
  const [lit] = useState(() => new Animated.Value(on ? 1 : 0));
  useEffect(() => {
    if (reduce) return lit.setValue(on ? 1 : 0);
    Animated.timing(lit, { toValue: on ? 1 : 0, duration: CHIP_MS, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }).start();
  }, [on, reduce, lit]);
  return (
    // Picked like the segmented control (Seg): white with dark text, a tick, no lime, since the
    // white chip is already the answer to the tap.
    <Tappable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      aria-checked={on}
      onPress={() => {
        if (!on) tick();
        onPress();
      }}
      highlight="none"
      style={styles.chip}
    >
      <Animated.View pointerEvents="none" style={[styles.chipFill, { opacity: lit }]} />
      {/* Two labels crossfading, white out as dark comes in, so neither sits on a fill it can't be
          read on. Only one is read out: the name is the label, once. */}
      <Animated.View style={{ opacity: lit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}>
        <T v="labelSmall" c={color.ink}>{label}</T>
      </Animated.View>
      <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden style={[styles.chipInk, { opacity: lit }]}>
        <T v="labelSmall" c={color.bg}>{label}</T>
      </Animated.View>
    </Tappable>
  );
}

/**
 * The list under the chips changing order: it fades out, swaps, and comes back rising 8pt, so
 * you see the order change instead of rows jumping. A glide per row (reorderGlide) doesn't fit
 * here: switching moves companies between the two cards while both cards change height.
 */
function useSwap<K>(value: K): { shown: K; style: object } {
  const reduce = useReduceMotion();
  const [shown, setShown] = useState(value);
  const [o] = useState(() => new Animated.Value(1));
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (reduce) return;
    Animated.timing(o, { toValue: 0, duration: OUT_MS, easing: Easing.in(Easing.quad), useNativeDriver: NATIVE }).start(({ finished }) => {
      // A newer tap stopped this fade: that tap's own fade swaps in its order.
      if (!finished) return;
      setShown(value);
      Animated.timing(o, { toValue: 1, duration: IN_MS, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start();
    });
  }, [value, reduce, o]);
  // Reduce Motion: the new order at once, no fade.
  return { shown: reduce ? value : shown, style: reduce ? {} : { opacity: o, transform: [{ translateY: o.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] } };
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
  // "1h free from arrival": one phrase, not two clauses after commas.
  const rulesLine = `${freeText} from ${s.rules.start === 'appt' ? 'appointment' : 'arrival'}`;
  const found = searchPolicies(
    POLICIES.filter((p) => p.company !== s.company),
    query,
  );
  const swap = useSwap(sort);
  const { top, rest } = splitPolicies(found, swap.shown);

  return (
    <Screen tabs header={<PageHead title="Companies" />}>
      {TXT === 'l' ? (
        <>
          <T v="bodyStrong" accessibilityRole="header" aria-level={2}>Your company</T>
          <Gap h={8} />
        </>
      ) : null}
      {/* The card every company below is compared with, so it's lit (Edward, 30 Nov): a dark card
          with lime light along its lower edge, in the v8 layout. The rate leads; the rest of your
          rules in one line under it, kept clear of the light. The whole card opens your rules. */}
      <Tappable
        accessibilityRole="button"
        accessibilityLabel={`Your company, ${s.company ?? ''}, ${rate}, ${rulesLine}`}
        accessibilityHint="Opens your rules"
        onPress={() => router.push('/rules')}
        style={[styles.tile, paidGlow?.card, CARD === 'd' && { paddingBottom: 24 }]}
      >
        <EdgeLight at={0.55} to={1} small />
        {'defghijkl'.includes(TXT) ? (
          <MoreLayouts kind={TXT} plate={(k: number) => (logo ? (
            <View style={[styles.plate, logo.plate === 'dark' && styles.markDark, k < 0.7 && { paddingHorizontal: 7, paddingVertical: 4, borderRadius: 9 }]}>
              <Image
                source={logo.src}
                style={{ width: logo.w * LOGO_SCALE * k, height: logo.h * LOGO_SCALE * k, transform: [{ translateX: (logo.nudge ?? 0) * LOGO_SCALE * k }] }}
                resizeMode="contain"
                accessibilityIgnoresInvertColors
              />
            </View>
          ) : (
            // No logo on file: the name stands in, in the label's line.
            <T v="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{s.company ?? 'Your company'}</T>
          ))} rateWord={rateWord} freeText={freeText} from={s.rules.start === 'appt' ? 'appointment' : 'arrival'} company={s.company ?? undefined} />
        ) : (<>
        <View style={styles.tileTop}>
          {logo ? (
            <View style={[styles.plate, logo.plate === 'dark' && styles.markDark]}>
              <Image
                source={logo.src}
                style={{ width: logo.w * LOGO_SCALE * (SMALL ? 0.75 : 1), height: logo.h * LOGO_SCALE * (SMALL ? 0.75 : 1), transform: [{ translateX: (logo.nudge ?? 0) * LOGO_SCALE * (SMALL ? 0.75 : 1) }] }}
                resizeMode="contain"
                accessibilityIgnoresInvertColors
              />
            </View>
          ) : (
            // No logo on file (a company typed in, or none picked yet): the name stands in as a
            // wordmark, sized to carry about the weight a logo plate does, on one line.
            <T
              v="bodyStrong"
              numberOfLines={1}
              style={[styles.wordmark, !s.company && { color: color.sub }]}
            >
              {s.company ?? 'Your company'}
            </T>
          )}
          {/* A plain chevron, no circle (Edward, 2 Dec). White, not the rows' grey: next to the
              white logo and the 48pt rate a grey one read faint, and it's the card's only cue. */}
          {MID ? null : <ChevronRight size={24} c={color.ink} />}
        </View>
        {MID ? (
          <View pointerEvents="none" style={{ position: 'absolute', right: 20, top: 0, bottom: 0, justifyContent: 'center' }}>
            <ChevronRight size={24} c={color.ink} />
          </View>
        ) : null}
        <Gap h={CARD === 'd' ? 16 : 18} />
        {/* Label, number, detail, as the app's other big-number cards ("Still owed to you",
            the amount, "1 open claim"). "Your company" was in the line under the rate, mixed in
            with the rules (Edward, 7 Dec). The rate is the number, so the line is only the rest. */}
        <T v="bodySmall" c={color.sub} style={EVEN ? { marginBottom: LABEL_GAP } : undefined}>Your company</T>
        <Figure text={TXT === 'c' ? rateWord : rate} unit={TXT === 'c' ? '/hr' : undefined} style={[type.numberL, styles.tileFigure]} />
        <Gap h={EVEN ? DETAIL_GAP : 4} />
        <T v="bodySmall" c={color.sub}>{rulesLine}</T>
        </>)}
      </Tappable>

      <Gap h={32} />
      {/* A noun, like every other section label ("Needs you", "History"): the sentence it
          replaced read as a heading (Edward, 5 Dec). The $/hr on each row says what they're
          compared on; the chevrons say a row opens. */}
      <T v="bodyStrong" accessibilityRole="header" aria-level={2}>Other companies</T>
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
      {/* The search and the chips are one set of controls, so 8 apart like the chips themselves;
          the list keeps its 16. It was 10, a third spacing for no reason. */}
      <Gap h={8} />
      <Chips value={sort} onChange={setSort} />
      {found.length ? null : (
        <>
          <Gap h={24} />
          <T v="bodySmall">{`No company called “${query.trim()}” in Docket’s list yet.`}</T>
        </>
      )}
      <Animated.View style={swap.style}>
        <Group list={top} />
        <Group title={REST[swap.shown]} list={rest} />
      </Animated.View>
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
  // Stand-in for a logo: the h2 face at 22, so it sits at a plate's height and shrinks to fit.
  wordmark: { ...type.h2, fontSize: 22, lineHeight: 28, flexShrink: 1 },
  tileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 40 },
  // The unit at half the rate's size (h2, 24 to 48), on its baseline: at full size the slash was
  // the tallest mark on the card (Edward, 7 Dec).
  unit: { fontFamily: type.h2.fontFamily, fontSize: type.h2.fontSize, letterSpacing: type.h2.letterSpacing, color: color.ink },
  tileFigure: { color: color.ink, fontVariant: ['tabular-nums'] },
  // The same field as every field on the page itself (amount, phone, the company picker's search):
  // solid graphite with no edge at rest, a 2pt ring on focus.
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
  chipFill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 22, borderCurve: 'continuous', backgroundColor: color.ink },
  chipInk: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  markDark: { backgroundColor: color.logoPlateDark },
  link: { color: color.sub, textDecorationLine: 'underline' },
});
