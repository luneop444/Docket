import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useContext, useEffect, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { RiseCtx } from '../components/backdrop';
import { BackBar, PageTitle, Screen, useInsets } from '../components/Chrome';
import { Chip } from '../components/Chip';
import type { Shot } from '../components/ScanViewfinder';
import { Scanner } from '../components/Scanner';
import { TimesColumns, TimesDivider, TimesRow } from '../components/TimesTable';
import { Button, Card, Gap, Row, T } from '../components/ui';
import { clock, dur } from '../logic/format';
import { placeOf } from '../logic/state';
import { bolFromReading, type BolTimes } from '../logic/stop';
import { useStore } from '../state/AppStore';
import { DocReadError, DocReadingOff, pickFile, postDoc, shrinkPhoto, type DocFile } from '../state/readDoc';
import type { BolReading } from '../state/readBol';
import { color, radius } from '../theme/tokens';

/** Within this many minutes, the BOL and location times agree (the summary uses the same line). */
const AGREE_MIN = 15;

type Step = 'start' | 'capture' | 'reading' | 'found';
interface Page {
  file: DocFile;
  preview: string | null;
}

const READING = ['Reading the page', 'Finding the times', 'Checking them', 'Done'];

/**
 * Snap the signed BOL, opened from the island when the geofence sees you leave. Optional. Built
 * like the settlement scan (Edward, 25 Nov): a short page with what it checks against and the
 * way out, then the full-screen scanner; the photo reads straight away and the times come up on
 * a sheet over it, next to your location times, before they count. The old page had a big empty
 * photo box that did the same thing as the Take photo button, and a privacy card the scanner
 * already says in one line.
 */
export default function SnapBol() {
  const { s, a } = useStore();
  // ?go=1: opened from Today's "Add your BOL", which already asked, so straight to the
  // camera; closing it goes back to Today, not to this page's ask.
  const go = useLocalSearchParams<{ go?: string }>().go === '1';
  const [step, setStep] = useState<Step>(go ? 'capture' : 'start');
  const [page, setPage] = useState<Page | null>(null);
  const [done, setDone] = useState(0);
  const [times, setTimes] = useState<BolTimes | null>(null);
  // A read that found nothing: the camera then offers the skip too, so it's not a dead end.
  const [failed, setFailed] = useState(false);
  const shown = usePercent(step === 'reading' ? done : 3);
  const place = placeOf(s.load).short;
  const arrive = s.stop.arrive;
  const leave = s.stop.leave ?? s.now;

  function finish(bol: boolean, t?: BolTimes) {
    a.logStop(bol, t);
    router.replace('/summary');
  }

  async function read(p: Page) {
    setPage(p);
    setStep('reading');
    setDone(0);
    try {
      const r = await postDoc<BolReading>('read-bol', p.file, 'BOL');
      setDone(1);
      if (!r.found || (!r.in && !r.out)) {
        a.toast(r.note || 'No times found on that page. Try again, or skip.');
        setFailed(true);
        setPage(null);
        setStep('capture');
        return;
      }
      setTimes(bolFromReading(s.stop, { in: r.in ?? null, out: r.out ?? null, note: r.note ?? '' }));
      setDone(2);
      await wait(250);
      setDone(3);
      await wait(350);
      setStep('found');
    } catch (e) {
      if (e instanceof DocReadingOff) {
        // No API key on this site. The photo still counts; a prototype stop shows its labeled sample reading.
        if (s.stop.live) a.toast('Photo saved. Reading the times is off on this site.');
        return finish(true);
      }
      a.toast(e instanceof DocReadError ? e.message : 'Couldn’t read the BOL. Try again, or skip.');
      setFailed(true);
      setPage(null);
      setStep('capture');
    }
  }

  async function takePhoto() {
    try {
      const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 };
      if (Platform.OS !== 'web') {
        const cam = await ImagePicker.requestCameraPermissionsAsync();
        if (!cam.granted) {
          const lib = await ImagePicker.launchImageLibraryAsync(opts);
          if (lib.canceled) return;
          return read({ file: await shrinkPhoto(lib.assets[0].uri), preview: lib.assets[0].uri });
        }
      }
      const r = await ImagePicker.launchCameraAsync(opts);
      if (r.canceled) return;
      read({ file: await shrinkPhoto(r.assets[0].uri), preview: r.assets[0].uri });
    } catch {
      a.toast('Couldn’t open the camera.');
    }
  }

  async function chooseFile() {
    try {
      const f = await pickFile();
      if (f) read({ file: f, preview: f.mediaType === 'image/jpeg' ? `data:image/jpeg;base64,${f.base64}` : null });
    } catch (e) {
      a.toast(e instanceof DocReadError ? e.message : 'Couldn’t open that file.');
    }
  }

  if (step !== 'start') {
    const pages = page ? [page] : [];
    return (
      <Scanner
        stage={step === 'capture' ? 'capture' : step}
        title="Bill of lading"
        pageLabel="Your bill of lading"
        sample={false}
        samplePage={null}
        pages={pages}
        progress={{ pct: shown, text: READING[Math.min(done, READING.length - 1)] }}
        sheet={
          times ? (
            <Found
              times={times}
              arrive={arrive}
              leave={leave}
              onRetake={() => {
                setPage(null);
                setTimes(null);
                setStep('capture');
              }}
              onConfirm={() => finish(true, times)}
              onFix={() => {
                finish(true, times);
                a.openFix();
              }}
            />
          ) : null
        }
        skip={failed && step === 'capture' ? { label: 'Skip the BOL', onPress: () => finish(false) } : undefined}
        onShot={(shot: Shot | 'sample') => shot !== 'sample' && read(shot)}
        onFallback={takePhoto}
        onFile={chooseFile}
        onDone={() => page && read(page)}
        onClose={() => {
          setPage(null);
          setTimes(null);
          if (step === 'capture' && go) router.navigate('/today');
          else setStep(step === 'capture' ? 'start' : 'capture');
        }}
      />
    );
  }

  return (
    <Screen header={<BackBar label="Today" onPress={() => router.navigate('/today')} />}>
      <T v="bodySmall">You left {place} at {clock(leave)}</T>
      <Gap h={8} />
      <PageTitle text="Scan your bill of lading">
        <T v="h2">Scan your bill of lading</T>
      </PageTitle>
      <Gap h={8} />
      <T v="bodySmall">Docket checks the in and out times the facility wrote against yours.</T>
      <Gap h={16} />
      <Card>
        {/* As the claim sheet's rows: the label grey, the time white, both regular (Edward, 7 Dec:
            both sides bold was two emphases in one row). */}
        <Row base style={styles.timeRow}>
          <T v="body" c={color.sub} style={styles.flex}>Arrived</T>
          <T v="body" c={color.ink}>{arrive != null ? clock(arrive) : 'Not timed'}</T>
        </Row>
        <View style={styles.rule} />
        <Row base style={styles.timeRow}>
          <T v="body" c={color.sub} style={styles.flex}>Left</T>
          <T v="body" c={color.ink}>{clock(leave)}</T>
        </Row>
      </Card>
      <Gap h={24} />
      <Button label="Scan the BOL" onPress={() => setStep('capture')} />
      <Gap h={8} />
      <T v="bodyTiny" style={styles.center}>Read on your phone. The photo isn’t kept.</T>
      <Gap h={16} />
      <Button label="Skip the BOL" variant="quiet" onPress={() => finish(false)} />
    </Screen>
  );
}

/**
 * The times read, on a sheet over the photo, each next to your location time. One check, here:
 * do they match the paper? It said "Use these times", but detention always runs on location
 * times, and the summary then asked the same question again.
 */
function Found({
  times,
  arrive,
  leave,
  onRetake,
  onConfirm,
  onFix,
}: {
  times: BolTimes;
  arrive: number | null | undefined;
  leave: number;
  onRetake: () => void;
  onConfirm: () => void;
  onFix: () => void;
}) {
  const ready = useContext(RiseCtx) ?? undefined;
  const { footerBottom } = useInsets();
  const { height } = useWindowDimensions();
  const gaps = [
    times.in != null && arrive != null ? Math.abs(times.in - arrive) : null,
    times.out != null ? Math.abs(times.out - leave) : null,
  ].filter((g): g is number => g != null);
  const off = gaps.length ? Math.max(...gaps) : null;
  // When they disagree, say what that means for the pay, for the time that's furthest apart.
  const inGap = times.in != null && arrive != null ? Math.abs(times.in - arrive) : -1;
  const outGap = times.out != null ? Math.abs(times.out - leave) : -1;
  const apart =
    off == null || off <= AGREE_MIN
      ? null
      : inGap >= outGap
        ? { verb: 'arrived', bol: times.in as number, mine: arrive as number }
        : { verb: 'left', bol: times.out as number, mine: leave };
  const rows: { label: string; bol: number | null; mine: number | null | undefined }[] = [
    { label: 'In', bol: times.in, mine: arrive },
    { label: 'Out', bol: times.out, mine: leave },
  ];
  return (
    // Solid white like the settlement's result sheet: it's numbers to check, not chrome.
    <View style={[styles.sheet, { paddingBottom: footerBottom + 8, maxHeight: height * 0.78 }]} onLayout={() => ready?.()}>
      <T v="h2">Do these match your paper?</T>
      <Gap h={4} />
      <T v="bodySmall" c={color.sub}>
        Times read from your photo
      </T>
      <Gap h={16} />
      {/* The stop's own times table, the one this saves into, with the BOL's column beside yours
          (Edward, 8 Dec: the read had a layout of its own and read as slop). */}
      <Card>
        <Row base style={styles.cardHead}>
          <T v="bodyStrong" style={styles.flex}>
            Times
          </T>
          {off == null ? null : off <= AGREE_MIN ? <Chip text="Matches yours" tone="lime" /> : <Chip text={`Off by ${dur(off)}`} tone="flag" />}
        </Row>
        <TimesColumns />
        <TimesDivider />
        {rows.map((r, i) => (
          <View key={r.label}>
            {i ? <TimesDivider /> : null}
            <TimesRow
              k={r.label}
              yours={r.mine != null ? clock(r.mine) : '—'}
              bol={r.bol != null ? clock(r.bol) : '—'}
              off={r.bol != null && r.mine != null && Math.abs(r.bol - r.mine) > AGREE_MIN}
              last={i === rows.length - 1}
              spoken={`yours ${r.mine != null ? clock(r.mine) : 'none'}, BOL ${r.bol != null ? clock(r.bol) : 'not on it'}`}
            />
          </View>
        ))}
      </Card>
      {apart ? (
        <>
          <Gap h={8} />
          <T v="bodySmall">{`The BOL says you ${apart.verb} at ${clock(apart.bol)}. Detention still uses your ${clock(apart.mine)}.`}</T>
          <Gap h={12} />
          {/* The app's text button (Edward, 5 Dec): it was underlined like a web link, which
              nothing else in the app is. */}
          <Button label="Fix my time" variant="text" onPress={onFix} />
        </>
      ) : null}
      <Gap h={16} />
      {/* The app's pair: the step as a full-width pill, the other way out as text under it. */}
      <Button label="Yes, save" onPress={onConfirm} />
      <Gap h={4} />
      <Button label="Retake" variant="text" onPress={onRetake} />
    </View>
  );
}

/** A percent that keeps moving while it reads, and lands on 100 when it's done. */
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

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  rule: { height: 1, backgroundColor: color.line },
  timeRow: { paddingVertical: 12 },
  cardHead: { alignItems: 'center', paddingBottom: 12 },
  pair: { gap: 8 },
  sheet: {
    backgroundColor: color.bg,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderCurve: 'continuous',
    paddingTop: 24,
    paddingHorizontal: 20,
    boxShadow: '0 -8px 24px rgba(0,0,0,0.095)',
  },
});
