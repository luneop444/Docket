import * as ImagePicker from 'expo-image-picker';
import { useContext, useEffect, useRef, useState } from 'react';
import { Animated, type GestureResponderEvent, Image, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { gotFromSettlement, type Claim } from '../logic/claims';
import { sameLoad, type SettlementReading } from '../logic/documents';
import { money } from '../logic/format';
import { loadNo } from '../logic/sampleData';
import { AmountField } from './AmountField';
import { useStore } from '../state/AppStore';
import { DocReadError, DocReadingOff, pickFile, postDoc, shrinkPhoto, type DocFile } from '../state/readDoc';
import { color, flat, radius } from '../theme/tokens';
import { RiseCtx } from './backdrop';
import { useReduceMotion } from './stepMotion';
import { BackBar, Screen, useInsets } from './Chrome';
import { Chip } from './Chip';
import { AmountCard, RailList, RailRow } from './Slab';
import { ClaimArt } from './Thumbs';
import { DocIcon } from './Icons';
import { Scanner } from './Scanner';
import { Button, Card, Gap, Row, T } from './ui';
import { Tappable } from './Tappable';

/** One page to read: the file sent, and what to show of it (a PDF has no picture here). */
interface Page {
  file: DocFile | null;
  preview: string | null;
}

type Step = 'capture' | 'reading' | 'found' | 'review';

/**
 * Scanning a settlement: take the photo (or pick the PDF or screenshot from the company's app)
 * and it's read straight away, then check what it found before it counts. The driver can fix
 * any number the read got wrong, or add another page. Always the real read: no drawn sample
 * page (Dan, 24 Nov: "scan should work"; too many steps to take a photo).
 */
export function SettlementScan({
  label,
  claims,
  onCancel,
  onType,
  onConfirm,
}: {
  label: string;
  claims: Claim[];
  onCancel: () => void;
  /** Can't scan it: type the detention total instead (the camera opens straight from Claims). */
  onType?: () => void;
  /** What the settlement paid each claim (0 = not on it); claims it couldn't look for. */
  onConfirm: (got: Record<string, number>, unmatched: string[]) => void;
}) {
  const { a } = useStore();
  const [step, setStep] = useState<Step>('capture');
  const [pages, setPages] = useState<Page[]>([]);
  const [done, setDone] = useState(0); // reading steps finished
  const [got, setGot] = useState<Record<string, number>>({});
  const [unmatched, setUnmatched] = useState<string[]>([]);

  async function takePhoto() {
    try {
      const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 };
      if (Platform.OS !== 'web') {
        const cam = await ImagePicker.requestCameraPermissionsAsync();
        if (!cam.granted) {
          const lib = await ImagePicker.launchImageLibraryAsync(opts);
          if (lib.canceled) return;
          return shoot({ file: await shrinkPhoto(lib.assets[0].uri), preview: lib.assets[0].uri });
        }
      }
      const r = await ImagePicker.launchCameraAsync(opts);
      if (r.canceled) return;
      shoot({ file: await shrinkPhoto(r.assets[0].uri), preview: r.assets[0].uri });
    } catch {
      a.toast('Couldn’t open the camera.');
    }
  }

  async function chooseFile() {
    try {
      const f = await pickFile();
      if (f) shoot({ file: f, preview: f.mediaType === 'image/jpeg' ? `data:image/jpeg;base64,${f.base64}` : null });
    } catch (e) {
      a.toast(e instanceof DocReadError ? e.message : 'Couldn’t open that file.');
    }
  }

  // A page in reads straight away, with every page so far: no Done to tap (most settlements are
  // one page; a second one is added from the result).
  const shoot = (p: Page) => {
    const all = [...pages, p];
    setPages(all);
    void read(all);
  };

  async function read(pages: Page[]) {
    setStep('reading');
    setDone(0);
    try {
      const lines: SettlementReading['loads'] = [];
      let found = false;
      let note = '';
      for (const p of pages) {
        if (!p.file) continue;
        const r = await postDoc<SettlementReading>('read-settlement', p.file, 'settlement');
        found = found || r.found;
        note = note || r.note;
        lines.push(...r.loads);
      }
      setDone(1);
      if (!found) {
        a.toast(note || 'No loads found on that page. Try again, or type the detention total.');
        // A page that read as nothing isn't kept for the next try.
        setPages([]);
        setStep('capture');
        return;
      }
      const m = gotFromSettlement(claims, lines, sameLoad);
      setDone(2);
      setGot(m.got);
      setUnmatched(m.unmatched);
      setDone(3);
      await wait(350);
      setStep('found');
    } catch (e) {
      a.toast(e instanceof DocReadingOff || e instanceof DocReadError ? e.message : 'Couldn’t read the settlement. Try again, or type the total.');
      setPages([]);
      setStep('capture');
    }
  }

  const shown = usePercent(step === 'reading' ? done : 3);
  const pageArt = () => (pages.length ? <PageView page={pages[pages.length - 1]} /> : null);

  if (step === 'reading' || step === 'found') {
    return (
      <Scanner
        stage={step}
        title={`${label} settlement`}
        sample={false}
        samplePage={null}
        pages={pages}
        progress={{ pct: shown, text: READING[Math.min(done, READING.length - 1)] }}
        sheet={
          <Found
            label={label}
            claims={claims}
            got={got}
            unmatched={unmatched}
            onFix={() => setStep('review')}
            onConfirm={() => onConfirm(got, unmatched)}
          />
        }
        onShot={() => {}}
        onFallback={() => {}}
        onFile={() => {}}
        onDone={() => {}}
        onClose={() => {
          setPages([]);
          setStep('capture');
        }}
      />
    );
  }

  if (step === 'review') {
    return (
      <Review
        label={label}
        claims={claims}
        got={got}
        unmatched={unmatched}
        art={pageArt()}
        onFix={(id, v) => setGot((g) => ({ ...g, [id]: v }))}
        onBack={() => setStep('found')}
        onMore={() => setStep('capture')}
        onAgain={() => {
          setPages([]);
          setStep('capture');
        }}
        onConfirm={() => onConfirm(got, unmatched)}
      />
    );
  }

  // Capture: the full-screen scanner.
  return (
    <Scanner
      title={`${label} settlement`}
      sample={false}
      samplePage={null}
      pages={pages}
      onShot={(shot) => shot !== 'sample' && shoot(shot)}
      onFallback={takePhoto}
      onFile={chooseFile}
      onDone={() => void read(pages)}
      onClose={onCancel}
      skip={onType ? { label: 'Type the total instead', onPress: onType } : undefined}
    />
  );
}

/** Check what the read found, load by load, and fix anything it got wrong, before it counts. */
function Review({
  label,
  claims,
  got,
  unmatched,
  art,
  onFix,
  onBack,
  onMore,
  onAgain,
  onConfirm,
}: {
  label: string;
  claims: Claim[];
  got: Record<string, number>;
  unmatched: string[];
  art: React.ReactNode;
  onFix: (id: string, v: number) => void;
  onBack: () => void;
  /** Another page of the same settlement: everything is read again with it. */
  onMore: () => void;
  onAgain: () => void;
  onConfirm: () => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [amt, setAmt] = useState('');
  const found = claims.filter((c) => !unmatched.includes(c.id));
  const total = found.reduce((t, c) => t + (got[c.id] ?? 0), 0);
  const open = (c: Claim) => {
    setEditing(c.id);
    setAmt(got[c.id] ? got[c.id].toFixed(2) : '');
  };
  const save = (id: string, v: number) => {
    onFix(id, Math.max(0, Math.round(v * 100) / 100));
    setEditing(null);
  };
  return (
    <Screen
      header={<BackBar label="Back" onPress={onBack} />}
      footer={
        <>
          <Button label="Looks right" onPress={onConfirm} />
          <Button label="Add another page" variant="white" onPress={onMore} />
          <Button label="Start over" variant="text" onPress={onAgain} />
        </>
      }
    >
      <T v="bodySmall">{label} settlement</T>
      <Gap h={8} />
      <T v="h2">Check what it found</T>
      <Gap h={8} />
      <T v="body" c={color.sub}>
        {money(total)} of detention for your claims. If a number’s wrong, tap the load to fix it.
      </T>
      <Gap h={20} />
      {art ? (
        <>
          <View style={[styles.frame, styles.portraitSmall]}>{art}</View>
          <Gap h={16} />
        </>
      ) : null}
      <Card>
        {claims.map((c, i) => {
          const no = loadNo(c.load);
          const miss = unmatched.includes(c.id);
          const v = got[c.id] ?? 0;
          return (
            <View key={c.id}>
              {i ? <View style={styles.rule} /> : null}
              <Tappable
                accessibilityRole="button"
                accessibilityLabel={`Fix ${c.load.name}`}
                disabled={miss}
                onPress={() => (editing === c.id ? setEditing(null) : open(c))}
                style={[styles.loadRow]}
              >
                <Row base>
                  <View style={styles.flex}>
                    <T v="bodyStrong">{c.load.name}</T>
                    {no ? <T v="bodyTiny">Load {no}</T> : null}
                    <T v="bodyTiny">Claimed {money(c.left)}</T>
                  </View>
                  {miss ? (
                    <Chip text="No load number" />
                  ) : v > 0 ? (
                    <Chip text={`Detention ${money(v)}`} tone={v >= c.left - 0.005 ? 'lime' : 'plain'} />
                  ) : (
                    <Chip text="Not on it" tone="flag" />
                  )}
                </Row>
              </Tappable>
              {editing === c.id ? (
                <View style={styles.edit}>
                  <T v="bodyTiny">What the settlement shows for this load</T>
                  <AmountField
                    value={amt}
                    onChange={setAmt}
                    label={`Detention for ${c.load.name}`}
                    autoFocus
                    onSubmit={() => save(c.id, parseFloat(amt) || 0)}
                  />
                  <Row style={styles.pair}>
                    <Button label="Not on it" variant="white" small style={styles.flex} onPress={() => save(c.id, 0)} />
                    <Button label="Save" small style={styles.flex} onPress={() => save(c.id, parseFloat(amt) || 0)} />
                  </Row>
                </View>
              ) : null}
              {miss ? <T v="bodyTiny" style={styles.missNote}>It has no load number to look for. It stays open for the next check.</T> : null}
            </View>
          );
        })}
      </Card>
    </Screen>
  );
}


/**
 * Pull the result sheet down to look at the statement behind it, and back up. It settles at one
 * of two places: open, or down to a peek of its title and amount. It follows the finger, and on
 * release goes the way it was flicked, or to the nearer place if it wasn't. Tapping the grabber
 * does the same. Under Reduce Motion it moves straight to the place.
 */
/** How far the sheet is pulled before what's under its answer has faded out. */
const PEEK_FADE = 90;

function usePullDown() {
  const reduce = useReduceMotion();
  const [y] = useState(() => new Animated.Value(0));
  const [down, setDown] = useState(false);
  // Sizes, where it sits, and the drag in progress: read and written only in handlers.
  const room = useRef({ h: 0, peek: 0, at: 0 });
  const drag = useRef({ y0: 0, y: 0, t: 0, v: 0 });
  const travel = () => Math.max(0, room.current.h - room.current.peek);
  const go = (toDown: boolean) => {
    const to = toDown ? travel() : 0;
    room.current.at = to;
    setDown(toDown);
    if (reduce) y.setValue(to);
    else Animated.spring(y, { toValue: to, friction: 12, tension: 90, useNativeDriver: Platform.OS !== 'web' }).start();
  };
  const handlers = {
    onStartShouldSetResponder: () => true,
    onResponderGrant: (e: GestureResponderEvent) => {
      const py = e.nativeEvent.pageY;
      drag.current = { y0: py, y: py, t: e.nativeEvent.timestamp, v: 0 };
    },
    onResponderMove: (e: GestureResponderEvent) => {
      const { pageY, timestamp } = e.nativeEvent;
      const d = drag.current;
      const dt = Math.max(1, timestamp - d.t);
      d.v = (pageY - d.y) / dt;
      d.y = pageY;
      d.t = timestamp;
      const t = travel();
      let v = room.current.at + (pageY - d.y0);
      // Past either end it gives a little, like a rubber band, instead of stopping dead.
      if (v < 0) v = v / 4;
      if (v > t) v = t + (v - t) / 4;
      y.setValue(v);
    },
    onResponderRelease: () => {
      const d = drag.current;
      const moved = d.y - d.y0;
      if (Math.abs(moved) < 4) return;
      const v = room.current.at + moved;
      go(Math.abs(d.v) > 0.3 ? d.v > 0 : v > travel() / 2);
    },
    onResponderTerminate: () => go(room.current.at > 0),
  };
  return {
    y,
    down,
    handlers,
    toggle: () => go(!down),
    setHeight: (h: number) => {
      room.current.h = h;
    },
    setPeek: (p: number) => {
      room.current.peek = p;
    },
  };
}

const READING = ['Reading the page', 'Finding your loads', 'Matching detention', 'Matching detention'];

/**
 * A percent that keeps moving while the read works: it creeps toward the end of the current
 * step and jumps when a step finishes, so it never sits still and never claims 100 early.
 */
function usePercent(done: number) {
  const [pct, setPct] = useState(0);
  useEffect(() => {
    if (done >= 3) return;
    const cap = Math.round(((done + 1) / 3) * 100) - 4;
    const id = setInterval(() => setPct((p) => (done === 0 && p > cap ? 0 : p >= cap ? p : Math.min(cap, p + Math.max(1, Math.round((cap - p) / 6))))), 60);
    return () => clearInterval(id);
  }, [done]);
  // Done reads 100% at once: it said "75% Done" while the count caught up (Edward, 8 Dec).
  return done >= 3 ? 100 : pct;
}

/**
 * What the read found, on a light sheet over the page: the answer first (how much short, or
 * all paid), then each load as read, so the driver can hold it against the paper. Nothing
 * counts until "Looks right".
 */
function Found({
  label,
  claims,
  got,
  unmatched,
  onFix,
  onConfirm,
}: {
  label: string;
  claims: Claim[];
  got: Record<string, number>;
  unmatched: string[];
  onFix: () => void;
  onConfirm: () => void;
}) {
  const found = claims.filter((c) => !unmatched.includes(c.id));
  const paid = found.reduce((t, c) => t + Math.min(got[c.id] ?? 0, c.left), 0);
  const short = Math.round(found.reduce((t, c) => t + Math.max(0, c.left - (got[c.id] ?? 0)), 0) * 100) / 100;
  const shortOn = found.filter((c) => (got[c.id] ?? 0) < c.left - 0.005);
  const which = shortOn.length === 1 ? (loadNo(shortOn[0].load) ? `load ${loadNo(shortOn[0].load)}` : shortOn[0].load.name) : `${shortOn.length} loads`;
  // Nothing to wait for (no glass to draw): it rises as soon as it's laid out.
  const ready = useContext(RiseCtx) ?? undefined;
  const { footerBottom } = useInsets();
  const { height } = useWindowDimensions();
  const pull = usePullDown();
  return (
    // Solid white, like the app's other sheets, not glass: this is the read's result, numbers
    // to check, so it's content (Apple HIG, Materials: no Liquid Glass in the content layer).
    // As glass, the statement's own lines showed through behind the rows being read.
    <Animated.View
      style={[styles.sheet, { paddingBottom: footerBottom + 8, maxHeight: height * 0.78, transform: [{ translateY: pull.y }] }]}
      onLayout={(e) => {
        pull.setHeight(e.nativeEvent.layout.height);
        ready?.();
      }}
    >
      {/* The top of the sheet is its handle: drag it down to see the whole statement. */}
      <View {...pull.handlers} style={styles.handle} onLayout={(e) => pull.setPeek(e.nativeEvent.layout.y + e.nativeEvent.layout.height + footerBottom + 8)}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={pull.down ? 'Show the result' : 'Show the whole statement'}
          onPress={pull.toggle}
          hitSlop={12}
          style={styles.grabberHit}
        >
          <View style={styles.grabber} />
        </Pressable>
        <T v="h2">{`${label} settlement`}</T>
        <Gap h={4} />
        <T v="bodySmall" c={color.sub}>
          Read from the statement
        </T>
        <Gap h={16} />
        {/* The answer as the page it saves into shows it: the amount card, short in its own
            words, then each load as the rows on Claims (Edward, 8 Dec: this read had chips and a
            layout of its own and read as slop). */}
        {short > 0 ? (
          <AmountCard
            label={paid <= 0.005 ? 'Not on this settlement' : 'Short on this settlement'}
            labelColor={color.flagInk}
            short
            amount={money(short)}
            basis={paid <= 0.005 ? `None of it is on ${which}` : `Paid ${money(paid)} of the ${money(paid + short)} you claimed`}
          />
        ) : (
          <AmountCard label="Paid on this settlement" amount={money(paid)} basis="All of what you claimed" />
        )}
      </View>
      {/* Below the answer, everything fades as the sheet is pulled down, so the peek is just the
          title and the amount, not a row cut off by the bottom edge (24 Nov). */}
      <Animated.View
        pointerEvents={pull.down ? 'none' : 'auto'}
        style={{ opacity: pull.y.interpolate({ inputRange: [0, PEEK_FADE], outputRange: [1, 0], extrapolate: 'clamp' }) }}
      >
      <Gap h={16} />
      <ScrollView style={styles.sheetRows} bounces={false} showsVerticalScrollIndicator={false}>
        <RailList>
          {claims.map((c) => {
            const miss = unmatched.includes(c.id);
            const v = got[c.id] ?? 0;
            const no = loadNo(c.load);
            const o = miss
              ? { text: 'No load number' }
              : v >= c.left - 0.005
                ? { text: `Paid ${money(v)}`, tone: 'lime' as const }
                : v > 0
                  ? { text: `Short · paid ${money(v)}`, tone: 'flag' as const }
                  : { text: 'Not on it', tone: 'flag' as const };
            return (
              <RailRow
                key={c.id}
                art={<ClaimArt stage={c.stage} />}
                title={c.load.name}
                line={o.text}
                lineTone={o.tone}
                meta={no ? `${c.load.day} · Load ${no}` : c.load.day}
                onPress={onFix}
                accessibilityHint="Fix what was read for this load"
              />
            );
          })}
        </RailList>
      </ScrollView>
      <Gap h={16} />
      {/* The app's pair: the step as a full-width pill, the other way out as text under it
          (Send claim to dispatch / Send later). Two half pills side by side were this sheet's alone. */}
      <Button label="Looks right" onPress={onConfirm} />
      <Gap h={4} />
      <Button label="Fix a load" variant="text" onPress={onFix} />
      </Animated.View>
    </Animated.View>
  );
}

/** A page as picked: the photo or screenshot, or a PDF tile. */
function PageView({ page }: { page: Page }) {
  return page.preview ? (
    <Image source={{ uri: page.preview }} style={styles.img} accessibilityLabel="Settlement page" />
  ) : (
    <View style={styles.pdf}>
      <DocIcon />
      <T v="bodyTiny">PDF</T>
    </View>
  );
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const styles = StyleSheet.create({
  flex: { flex: 1 },
  frame: { width: '100%', borderRadius: 24, borderCurve: 'continuous', overflow: 'hidden', ...flat },
  portrait: { aspectRatio: 3 / 4 },
  portraitSmall: { aspectRatio: 4 / 3 },
  img: { width: '100%', height: '100%', resizeMode: 'cover' },
  pdf: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: color.raise },
  rule: { height: 1, backgroundColor: color.line },
  loadRow: { paddingVertical: 12 },
  edit: { paddingBottom: 14, gap: 10 },
  pair: { gap: 8 },
  missNote: { paddingBottom: 12 },
  // The status under the figure, as the amount cards put their line under theirs.
  hero: { alignItems: 'flex-start', gap: 8 },
  // The handle: dragging it mustn't select its text instead (a mouse on the laptop).
  handle: { userSelect: 'none' } as object,
  // iOS's sheet grabber: 36 × 5, centred, 8 from the top edge.
  grabberHit: { alignSelf: 'center', paddingVertical: 8, marginTop: -16, marginBottom: 8 },
  grabber: { width: 36, height: 5, borderRadius: 2.5, backgroundColor: 'rgba(28,28,28,0.2)' },
  // The rows take the room they need; only a long list (past 78% of the screen) scrolls.
  sheetRows: { flexGrow: 0, flexShrink: 1 },
  // A bottom sheet: full width, on the bottom edge, rounded only on top (the phone's corners
  // finish the bottom), its shadow cast upward onto the page.
  sheet: {
    backgroundColor: color.bg,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderCurve: 'continuous',
    paddingTop: 24,
    paddingHorizontal: 20,
    boxShadow: '0 -8px 24px rgba(0,0,0,0.095)',
  },
  foundRow: { paddingVertical: 12 },
});
