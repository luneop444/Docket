import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Image, Keyboard, StyleSheet, TextInput, View, type HostInstance, type ScrollViewInstance, type TextInputInstance } from 'react-native';
import { LOGOS } from '../components/carrierLogos';
import { BAR_H, OnboardingBar, Screen, useInsets } from '../components/Chrome';
import { Tappable } from '../components/Tappable';
import { SearchIcon } from '../components/Icons';
import { TruckArt } from '../components/Thumbs';
import { INDEX_LETTERS, LetterIndex } from '../components/LetterIndex';
import { LiquidGroup, LiquidPill } from '../components/LiquidGlass';
import { Gap, noFocusRing, Option, T } from '../components/ui';
import { COMPANIES, SUGGESTED } from '../logic/sampleData';
import { useStore } from '../state/AppStore';
import { color, flat, isDark, type } from '../theme/tokens';

/** Setup step 2: who the driver works for. Real carrier names only; no made-up stats beside them. */
export default function PickCompany() {
  const { a } = useStore();
  // The search stays in reach (Edward, 1 Dec): once it scrolls up to the bar it docks there,
  // so 202 companies down you can still type a name instead of scrolling back.
  const { top } = useInsets();
  const fieldY = useRef(0);
  const [docked, setDocked] = useState(false);
  const [floatW, setFloatW] = useState(0);
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const field = useRef<TextInputInstance>(null);
  // Tapping Back blurs the field before the press lands, so remember the blur for a moment:
  // a Back right after typing still means "stop searching", not "leave this screen".
  const blurredAt = useRef(0);
  const q = query.trim();
  const hits = q ? COMPANIES.filter((c) => c.name.toLowerCase().includes(q.toLowerCase())).slice(0, 6) : [];
  const exact = COMPANIES.some((c) => c.name.toLowerCase() === q.toLowerCase());
  /** Every company A–Z, grouped by first letter like Contacts. Shown under the suggestions. */
  const byLetter = [...COMPANIES]
    .sort((x, y) => x.name.localeCompare(y.name))
    .reduce<[string, typeof COMPANIES][]>((groups, c) => {
      const letter = /[a-z]/i.test(c.name[0]) ? c.name[0].toUpperCase() : '#';
      const last = groups[groups.length - 1];
      if (last && last[0] === letter) last[1].push(c);
      else groups.push([letter, [c]]);
      return groups;
    }, []);

  // A–Z index. Positions are measured on screen at the moment they're needed:
  // stored layout values go stale on the web once fonts load and text reflows.
  const scroll = useRef<ScrollViewInstance>(null);
  const scrollY = useRef(0);
  const list = useRef<HostInstance>(null);
  const sections = useRef<Record<string, HostInstance | null>>({});
  const [showIndex, setShowIndex] = useState(false);
  function onScrollY(y: number) {
    scrollY.current = y;
    setDocked(fieldY.current - y < top + BAR_H + 6);
    if (q || !scroll.current || !list.current) return setShowIndex(false);
    const sv = scroll.current;
    const ls = list.current;
    sv.measureInWindow((_x, top, _w, h) =>
      ls.measureInWindow((_x2, listTop) => setShowIndex(listTop < top + h * 0.6)),
    );
  }
  function jump(letter: string) {
    // Like Contacts: a letter with no companies jumps to the next one that has some.
    const from = INDEX_LETTERS.indexOf(letter);
    const target = INDEX_LETTERS.slice(from).find((l) => sections.current[l]) ?? byLetter[byLetter.length - 1]?.[0];
    const node = target ? sections.current[target] : null;
    const sv = scroll.current;
    if (!node || !sv) return;
    sv.measureInWindow((_x, top) =>
      node.measureInWindow((_x2, y) => sv.scrollTo({ y: Math.max(0, scrollY.current + y - top), animated: false })),
    );
  }

  /** Back while searching returns to the list as it was before the field was tapped. */
  function back() {
    const searching = q || focused || Date.now() - blurredAt.current < 400;
    if (searching) {
      setQuery('');
      setFocused(false);
      blurredAt.current = 0;
      field.current?.blur();
      return;
    }
    router.dismissTo('/account');
  }

  /**
   * Return on the keyboard: the exact name or the only match is picked, a name with no match is
   * added, and with several matches the keyboard goes away so they can be read.
   */
  function submit() {
    const match = COMPANIES.find((c) => c.name.toLowerCase() === q.toLowerCase()) ?? (hits.length === 1 ? hits[0] : undefined);
    if (match) return pick(match.name, false);
    if (q && !hits.length) return pick(q, true);
    Keyboard.dismiss(); // either field: the inline one or the docked one
  }

  function pick(name: string, custom: boolean) {
    a.pickCompany(name, custom);
    // No preset rules: they'd be made up, so every driver enters their company's own.
    router.push('/edit-rules');
  }

  return (
    <Screen
      step={2}
      header={<OnboardingBar step={2} onBack={back} />}
      scrollRef={scroll}
      onScrollY={onScrollY}
      overlay={
        <>
          <LetterIndex onLetter={jump} visible={showIndex && !q} />
          {docked ? (
            // The same liquid glass as the back and step pills above it (LiquidPill): lens,
            // frost, tint, rims. It was a flat tint with the glass shadows (Edward, 2 Dec).
            <View style={[styles.float, { top: top + BAR_H + 6 }]} pointerEvents="box-none" onLayout={(e) => setFloatW(Math.round(e.nativeEvent.layout.width))}>
              {floatW ? (
                <LiquidGroup>
                  <LiquidPill w={floatW} h={50}>
                    <View style={styles.floatRow}>
                      <SearchIcon c={color.faint} />
                      <TextInput
                        value={query}
                        onChangeText={setQuery}
                        onFocus={() => setFocused(true)}
                        onBlur={() => {
                          blurredAt.current = Date.now();
                          setFocused(false);
                        }}
                        placeholder="Search or add your company"
                        placeholderTextColor={color.sub}
                        autoCorrect={false}
                        autoComplete="off"
                        style={styles.input}
                        accessibilityLabel="Company name"
                        returnKeyType="go"
                        onSubmitEditing={submit}
                      />
                    </View>
                  </LiquidPill>
                </LiquidGroup>
              ) : null}
            </View>
          ) : null}
        </>
      }
    >
      <T v="h2">Who do you drive for?</T>
      <Gap h={8} />
      <T v="body" c={color.sub}>Each company pays detention its own way.</T>
      <Gap h={20} />
      <View
        onLayout={(e) => {
          fieldY.current = e.nativeEvent.layout.y;
        }}
        style={[styles.field, focused && styles.fieldFocus, docked && styles.hidden]}
      >
        <SearchIcon c={color.faint} />
        <TextInput
          ref={field}
          value={query}
          onChangeText={setQuery}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            blurredAt.current = Date.now();
            setFocused(false);
          }}
          placeholder="Search or add your company"
          placeholderTextColor={color.sub}
          autoCorrect={false}
          autoComplete="off"
          style={styles.input}
          accessibilityLabel="Company name"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
      </View>
      <Gap h={24} />
      {!q ? (
        <>
          <T v="bodyStrong">Large fleets</T>
          <Gap h={10} />
          {/* Six visible before scrolling: Plaid found more visible choices meant fewer people had to search. */}
          <View style={styles.grid}>
            {SUGGESTED.map((c) => (
              <Tappable
                key={c.name}
                accessibilityRole="button"
                accessibilityLabel={c.name}
                onPress={() => pick(c.name, false)}
                give={0.97}
                style={styles.tile}
              >
                {({ lit }) => (
                  <>
                {/* One card: the logo straight on the tile, the name under it, both centered. */}
                <View style={styles.logoBox}>
                  {LOGOS[c.name] ? (
                    <Image
                      source={LOGOS[c.name].src}
                      style={{ width: LOGOS[c.name].w, height: LOGOS[c.name].h, transform: [{ translateX: LOGOS[c.name].nudge ?? 0 }] }}
                      resizeMode="contain"
                      accessibilityIgnoresInvertColors
                    />
                  ) : (
                    <T v="labelPill">{c.name}</T>
                  )}
                </View>
                {/* Ink on the lime while pressed: grey on lime was 1.4:1 (Edward's portfolio, 8 Dec). */}
                <T v="bodySmall" c={lit ? color.onSignal : color.sub} numberOfLines={1} style={styles.tileName}>
                  {LOGOS[c.name]?.short ?? c.name}
                </T>
                  </>
                )}
              </Tappable>
            ))}
          </View>
        </>
      ) : null}
      {!q ? (
        <>
          {/* Audit #3: not every driver has a company to name. These go straight to entering your own rules. */}
          <Gap h={16} />
          <View style={{ gap: 10 }}>
            <Option
              art={<TruckArt cue="own" ring={color.slab} />}
              label="I’m an owner-operator"
              sub="You’ll enter your own rules"
              onPress={() => pick('Owner-operator', true)}
            />
            <Option
              art={<TruckArt cue="hidden" ring={color.slab} />}
              label="I’d rather not say"
              sub="Enter your rules, no company name"
              onPress={() => pick('Not shared', true)}
            />
          </View>
        </>
      ) : null}
      <View style={{ gap: 8 }}>
        {hits.map((c) => (
          <Option key={c.name} label={c.name} onPress={() => pick(c.name, false)} />
        ))}
        {q && !exact ? (
          <Option label={`Add “${q}”`} sub="Not listed yet. You’ll enter your company’s rules." onPress={() => pick(q, true)} />
        ) : null}
      </View>
      {!q ? (
        <>
          <Gap h={32} />
          <View ref={list}>
            <T v="labelPill">All companies</T>
            {byLetter.map(([letter, list], i) => (
              <View
                key={letter}
                ref={(n) => {
                  sections.current[letter] = n;
                }}
                style={{ paddingTop: i === 0 ? 16 : 24 }}
              >
                <T v="labelPill" c={color.sub} accessibilityRole="header">
                  {letter}
                </T>
                <View style={styles.rule} />
                {list.map((c) => (
                  // A list row lights up in place, edge to edge, like the Companies tab rows (no give).
                  <Tappable
                    key={c.name}
                    accessibilityRole="button"
                    accessibilityLabel={c.name}
                    onPress={() => pick(c.name, false)}
                    give={1}
                    style={styles.row}
                  >
                    <T v="body">{c.name}</T>
                  </Tappable>
                ))}
              </View>
            ))}
          </View>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    // Figma E1 Search: 50 tall, a pill, 16 in, 10 between the glass and the text.
    height: 50,
    paddingHorizontal: 16,
    borderRadius: 25, borderCurve: 'continuous',
    // A field like every other on the page (amount, phone, Companies' search): solid graphite
    // with no edge, like the cards; the focus ring shows where you type.
    backgroundColor: color.slab,
  },
  // Docked under the bar: where the glass pill sits; the pill is LiquidPill, 50 tall like the field.
  float: { position: 'absolute', left: 20, right: 20, height: 50 },
  floatRow: { flex: 1, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  hidden: { opacity: 0 },
  fieldFocus: { boxShadow: `inset 0 0 0 2px ${color.ink}` },
  // One squircle per carrier: 16 padding, the logo then its name. The logos are transparent,
  // so no plate is needed. Centered: logos run 77 to 108 wide, and a short single-line name
  // under a centered logo reads as one unit in a two-column grid.
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    width: '48%',
    flexGrow: 1,
    padding: 16,
    gap: 12,
    borderRadius: 20, borderCurve: 'continuous',
    ...flat,
  },
  // The tallest logo is 32; every logo sits in the same band, centered, so the names line up.
  // White behind the logo in dark mode only: most logos vanish on black. 56 leaves 12 above and
  // below the tallest logo, near the 14 or so either side of the widest.
  logoBox: { height: isDark ? 56 : 36, justifyContent: 'center', alignItems: 'center', backgroundColor: color.logoPlate, borderRadius: 12, paddingHorizontal: isDark ? 10 : 0 },
  tileName: { textAlign: 'center' },
  rule: { height: 1, backgroundColor: color.line, marginTop: 8, marginRight: 24 },
  // Compact like Contacts; right padding leaves room for the A–Z strip.
  row: {
    minHeight: 56,
    justifyContent: 'center',
    paddingVertical: 8,
    // Margin, not padding, so the divider stops short of the A–Z strip like Contacts.
    marginRight: 24,
    // 12 of lime either side of the name when pressed; the negative margin keeps the name in place.
    paddingHorizontal: 12,
    marginLeft: -12,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  input: { ...type.body, fontSize: 17, flex: 1, minWidth: 0, color: color.ink, ...noFocusRing },
});
