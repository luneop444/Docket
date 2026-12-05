import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Screen, TopBar } from '../components/Chrome';
import { Timeline, type TimelineEvent } from '../components/Timeline';
import { Button, Gap, T } from '../components/ui';
import { color, type } from '../theme/tokens';

/**
 * v1 01 Welcome. Edward, 4 Dec: the middle of the screen was empty, and the headline and three
 * rows said what Docket does without showing it. Now it shows it: the Today card itself, lime
 * where the time is paid, with an example stop in detention. The card shows "timed" (the times
 * down its rail) and "checked" (what's owed), so the rows went. The glow is the app's own, on
 * the card where it means paid time, not a decoration on the screen.
 *
 * No privacy line under the buttons: the scanner says it where it applies, over the shutter.
 */
const EXAMPLE: TimelineEvent[] = [
  { title: 'Arrived at gate', detail: 'From your location', time: '11:40 AM', state: 'done', segment: 'past', icon: 'pin' },
  { title: 'Checked in', detail: 'You tapped at the dock', time: '11:52 AM', state: 'done', segment: 'past', icon: 'check' },
  { title: 'Free time ends', detail: '2 hours free after arrival', time: '1:40 PM', state: 'done', segment: 'past', icon: 'hourglass' },
  { title: 'Detention', detail: '2h 4m so far', time: 'Now', state: 'current', segment: 'none', icon: 'dollar' },
];

function Example() {
  return (
    <View accessible accessibilityLabel="An example stop: two hours of free time, then detention, $41.25 so far at $20 an hour" pointerEvents="none">
      {/* What's owed, as Today shows it: the reason for the app, the biggest thing on the screen. */}
      <View style={styles.figure}>
        <T v="bodySmall" c={color.sub}>
          Detention since 1:40 PM · $20/hr
        </T>
        <Gap h={6} />
        <Text style={[type.displayTimer, styles.tabular, { color: color.ink }]}>$41.25</Text>
      </View>
      <Gap h={24} />
      <Timeline events={EXAMPLE} glow />
    </View>
  );
}

export default function Welcome() {
  // Two layouts to compare (removed once one is picked).
  const { v } = useLocalSearchParams<{ v?: string }>();
  const cardFirst = v === 'b';
  return (
    <Screen
      header={<TopBar />}
      footer={
        <>
          <Button label="Create account" onPress={() => router.push('/sign-in')} />
          <Button label="I already have an account" variant="text" onPress={() => router.push({ pathname: '/sign-in', params: { mode: 'back' } })} />
        </>
      }
    >
      <Gap h={24} />
      {cardFirst ? (
        <>
          <Example />
          <Gap h={32} />
          <T v="h1">{'Your detention,\ntimed and checked.'}</T>
        </>
      ) : (
        <>
          <T v="h1">{'Your detention,\ntimed and checked.'}</T>
          <Gap h={32} />
          <Example />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  figure: { alignItems: 'center' },
  tabular: { fontVariant: ['tabular-nums'] },
});
