import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { Fragment, useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';
import { BackBar, PageTitle, Screen } from '../components/Chrome';
import { Button, Card, Gap, ListCard, ListRow, Pill, press, Row, Seg, T, TimeBar } from '../components/ui';
import { csvFileName, historyCsv, historyText, stopRows, type StopRow } from '../logic/export';
import { clock, dur, money } from '../logic/format';
import { dayLabel, placesFrom, weekLabel, weekStart } from '../logic/history';
import { done } from '../logic/haptics';
import { useStore } from '../state/AppStore';
import { color } from '../theme/tokens';
import { Tappable } from '../components/Tappable';

type PlaceSort = 'most' | 'shortest';

/** Save the CSV: a download in the browser, the share sheet on a phone. */
async function saveCsv(csv: string, name: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  }
  const r = await Share.share({ message: csv, title: name });
  return r.action !== Share.dismissedAction;
}

/** Every stop timed with "I'm here", newest week first, with copy and CSV export for disputes. */
export default function History() {
  const { s, a } = useStore();
  const rows = stopRows(s.history, s.rules);
  const total = rows.reduce((t, r) => t + r.owed, 0);
  const [placeSort, setPlaceSort] = useState<PlaceSort>('most');
  const all = placesFrom(s.history, s.rules);
  const places = placeSort === 'shortest' ? [...all].sort((x, y) => x.wait - y.wait || x.name.localeCompare(y.name)) : all;

  // Newest week first, newest stop first inside it.
  const weeks = new Map<number, StopRow[]>();
  for (const r of [...rows].reverse()) {
    const k = weekStart(r.h.dayStart + r.h.arrive * 60000);
    weeks.set(k, [...(weeks.get(k) ?? []), r]);
  }

  async function copy() {
    await Clipboard.setStringAsync(historyText(s.history, s.rules, s.company));
    done(); // haptics.ts: something you asked for finished
    a.toast('Copied. Paste it into a text or email.');
  }
  async function csv() {
    try {
      if (await saveCsv(historyCsv(s.history, s.rules), csvFileName(Date.now()))) {
        if (Platform.OS === 'web') a.toast('Saved to your downloads.');
      }
    } catch {
      a.toast('Couldn’t save the file.');
    }
  }

  return (
    <Screen
      header={<BackBar fallback="Claims" onPress={() => (router.canGoBack() ? router.back() : router.navigate('/paycheck'))} />}
    >
      <PageTitle text="Your stops">
        <T v="h2">Your stops</T>
      </PageTitle>
      <Gap h={8} />
      <T v="bodySmall">
        {rows.length
          ? `${rows.length} stop${rows.length === 1 ? '' : 's'} · ${money(total)} detention by your rules. Everything stays on this phone.`
          : 'Stops you time with “I’m here” show up here, with the times you need if your pay comes up short.'}
      </T>
      <Gap h={16} />
      {rows.length ? (
        <>
          <Card>
            <T v="bodyStrong">Keep a record</T>
            <Gap h={4} />
            <T v="bodySmall">Send it to your fleet manager, or keep the file in case a settlement comes up short.</T>
            <Gap h={12} />
            <Row style={{ gap: 12 }}>
              <Button label="Copy as text" variant="white" small style={{ flex: 1 }} onPress={copy} />
              <Button
                label={Platform.OS === 'web' ? 'Download CSV' : 'Share CSV'}
                variant="white"
                small
                style={{ flex: 1 }}
                onPress={csv}
              />
            </Row>
          </Card>
          {/* Moved here from Companies (Edward, 30 Nov): these are shippers and receivers, not
              employers, and they're built from the stops on this page. */}
          {all.length ? (
            <>
              <Gap h={24} />
              <T v="bodyStrong">Places you’ve stopped</T>
              <Gap h={10} />
              {all.length > 1 ? (
                <>
                  <Seg
                    options={[
                      { key: 'most', label: 'Most stops' },
                      { key: 'shortest', label: 'Shortest wait' },
                    ]}
                    value={placeSort}
                    onChange={setPlaceSort}
                    label="Sort places"
                  />
                  <Gap h={10} />
                </>
              ) : null}
              <ListCard>
                {places.map((p) => (
                  <ListRow key={p.name} accessibilityLabel={`${p.name}, ${p.visits} stop${p.visits > 1 ? 's' : ''}, usually ${dur(p.wait)}`}>
                    <View style={styles.body}>
                      <T v="body">{p.name}</T>
                      <T v="bodyTiny">
                        {`${p.visits} stop${p.visits > 1 ? 's' : ''}`}
                        {p.pastFree ? ` · ${p.pastFree} past free time` : ''}
                      </T>
                    </View>
                    <View style={styles.figure}>
                      <T v="numberS">{dur(p.wait)}</T>
                      <T v="bodyTiny" style={styles.right}>{p.visits > 1 ? 'usual wait' : 'wait'}</T>
                    </View>
                  </ListRow>
                ))}
              </ListCard>
              <Gap h={8} />
            </>
          ) : null}
          {[...weeks.entries()].map(([k, list]) => (
            <Fragment key={k}>
              <Gap h={20} />
              <T v="bodySmall" style={{ paddingLeft: 4 }}>{weekLabel(k)}</T>
              <Gap h={8} />
              <View style={{ gap: 8 }}>
                {list.map((r) => (
                  <StopCard key={r.h.id} r={r} onRemove={() => a.removeLogged(r.h.id)} onFix={() => a.openFixLogged(r.h.id)} />
                ))}
              </View>
            </Fragment>
          ))}
        </>
      ) : (
        <Button label="Go to Today" variant="quiet" small onPress={() => router.navigate('/today')} />
      )}
    </Screen>
  );
}

function StopCard({ r, onRemove, onFix }: { r: StopRow; onRemove: () => void; onFix: () => void }) {
  const { h, waited, paidMin, owed, long } = r;
  const hasBol = h.bolIn != null || h.bolOut != null;
  // Two taps: this record may be the driver's proof later.
  return (
    <Card flagged={long}>
      <Row base>
        <T v={long ? 'bodyStrong' : 'body'} numberOfLines={1} style={{ flex: 1 }}>{h.place}</T>
        {long ? null : <T v="numberS">{money(owed)}</T>}
      </Row>
      <T v="bodyTiny">
        {dayLabel(h.dayStart)}
        {h.load ? ` · Load ${h.load}` : ''} · {clock(h.arrive)} to {clock(h.leave)}
        {long ? ` ${dayLabel(h.dayStart + h.leave * 60000)}` : ''}
      </T>
      <Gap h={10} />
      {long ? (
        <>
          {/* Past a day isn't a real wait: "I left" was almost surely never tapped. It stays out
              of claims and totals until the driver fixes it (Edward, 30 Nov). */}
          <T v="bodySmall" c={color.ink}>{`${dur(waited)} wait. Did you forget to tap “I left”?`}</T>
          <Gap h={2} />
          <T v="bodyTiny">Not counted in your claims until you fix when you left.</T>
          <Gap h={12} />
          <Button label="Fix when you left" variant="white" small onPress={onFix} />
        </>
      ) : (
        <>
          <TimeBar free={Math.max(0, waited - paidMin)} detention={paidMin} />
          <Gap h={8} />
          <Row>
            <T v="bodyTiny">
              Waited {dur(waited)}
              {paidMin > 0 ? `, ${dur(paidMin)} past free time` : ', within free time'}
            </T>
            {hasBol ? <Pill label="BOL" /> : null}
          </Row>
        </>
      )}
      {/* One tap: the toast that follows has Undo, which Apple prefers to "are you sure". */}
      <Tappable highlight="fade" accessibilityRole="button" onPress={onRemove} hitSlop={8} give={1} style={[press.hit, { marginTop: 4 }]}>
        <T v="bodyTiny">Not a real stop? Remove it</T>
      </Tappable>
    </Card>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, minWidth: 0, gap: 2, alignItems: 'flex-start' },
  figure: { alignItems: 'flex-end', maxWidth: 110 },
  right: { textAlign: 'right' },
});
