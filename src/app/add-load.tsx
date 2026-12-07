import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { OnboardingBar, Screen } from '../components/Chrome';
import { PhoneArt } from '../components/Thumbs';
import { Button, ChoiceTile, Gap, T } from '../components/ui';
import { loadFromRateCon, type RateConReading } from '../logic/documents';
import { useStore } from '../state/AppStore';
import { DocReadError, DocReadingOff, pickFile, pickScreenshot, postDoc, type DocFile } from '../state/readDoc';
import { color } from '../theme/tokens';

type Source = 'share' | 'manual';

/**
 * Figma B1 Add a load: the rate con as it came in (a screenshot or PDF, read by Claude), or typed
 * in. Only what really works: no sample load, and no forwarding address that isn't there yet
 * (Dan, 24 Nov). Dedicated-route drivers see the same screen once, to set up their weekly stops.
 */
export default function AddLoad() {
  const { a } = useStore();
  // Opened from Your rules to change the saved weekly route.
  const weekly = useLocalSearchParams<{ weekly?: string }>().weekly === '1';
  const [source, setSource] = useState<Source>('share');
  const [reading, setReading] = useState(false);
  const typeIt = () => router.push({ pathname: '/check-stops', params: { source: 'manual' } });

  /** Claude reads the stops off the rate con; Check your stops opens with them. */
  async function read(pick: () => Promise<DocFile | null>) {
    let file: DocFile | null;
    try {
      file = await pick();
    } catch (e) {
      a.toast(e instanceof DocReadError ? e.message : 'Couldn’t open that file.');
      return;
    }
    if (!file) return;
    setReading(true);
    try {
      const r = await postDoc<RateConReading>('read-ratecon', file, 'rate con');
      if (!r.found) {
        a.toast(r.note || 'No stops found. Try another page, or type it in.');
        return;
      }
      router.push({ pathname: '/check-stops', params: { source: 'share', read: JSON.stringify(loadFromRateCon(r)) } });
    } catch (e) {
      if (e instanceof DocReadingOff) {
        // No API key on this site (or the local dev server): typing it in still works.
        a.toast('Reading rate cons is off here. Type the load in instead.');
        typeIt();
      } else {
        a.toast(e instanceof DocReadError ? e.message : 'Couldn’t read the rate con. Try again.');
      }
    } finally {
      setReading(false);
    }
  }

  const footer =
    source === 'share' ? (
      Platform.OS === 'web' ? (
        <>
          <Button label={reading ? 'Reading your rate con…' : 'Choose a screenshot or PDF'} disabled={reading} onPress={() => read(pickFile)} />
        </>
      ) : (
        <>
          <Button label={reading ? 'Reading your rate con…' : 'Choose a screenshot'} disabled={reading} onPress={() => read(pickScreenshot)} />
          <Button label="Choose a PDF" variant="quiet" disabled={reading} onPress={() => read(pickFile)} />
        </>
      )
    ) : (
      <Button label="Continue" onPress={typeIt} />
    );

  return (
    <Screen
      header={<OnboardingBar onBack={() => (router.canGoBack() ? router.back() : router.navigate('/today'))} />}
      footer={footer}
    >
      <T v="h2">{weekly ? 'Set up your weekly stops' : 'Add today’s load'}</T>
      <Gap h={8} />
      <T v="body" c={color.sub}>
        {weekly
          ? 'Share one rate con from your route. Docket keeps the stops and watches them on every run, so you won’t add loads again.'
          : 'Use the rate con dispatch sent. Docket reads the stops for you.'}
      </T>
      <Gap h={24} />
      <View style={{ gap: 10 }} accessibilityRole="radiogroup" accessibilityLabel="How to add the load">
        <ChoiceTile
          art={<PhoneArt screen="doc" ring={source === 'share' ? color.signal : color.slab} />}
          label="Share the rate con"
          sub="Screenshot or PDF"
          selected={source === 'share'}
          onPress={() => setSource('share')}
        />
        <ChoiceTile
          art={<PhoneArt screen="keys" />}
          label="Type it in"
          sub="Facilities and appointment times"
          selected={source === 'manual'}
          onPress={() => setSource('manual')}
        />
      </View>
      {/* Was the end of the first option's line: true of every way in, so it's said once, under both. */}
      <Gap h={14} />
      <T v="bodyTiny">Read on your phone. It isn’t kept.</T>
    </Screen>
  );
}
