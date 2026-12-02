import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Screen, TopBar } from '../components/Chrome';
import { ChecklistIcon, DocIcon, LocationIcon } from '../components/Icons';
import { Button, Gap, IconRow, T, type IconFn } from '../components/ui';
import { color } from '../theme/tokens';

/**
 * v1 01 Welcome. The headline, then what Docket does as three short rows (24 Nov: the time bar,
 * icon rows with subtitles and a privacy paragraph read as a wall of text, and the paragraph ran
 * under the button). The labels say it alone; "your company's rules", not "your rules", since a
 * driver doesn't set them. Privacy is one line under the button.
 *
 * Plain icon rows, not cards (Edward, 2 Dec: they looked tappable). A filled card is what the
 * app's tappable rows look like; information is plain IconRow, as on the location screen.
 */
const STEPS: { icon: IconFn; label: string }[] = [
  { icon: (c) => <LocationIcon c={c} />, label: 'Times your stops' },
  { icon: (c) => <ChecklistIcon c={c} />, label: 'Uses your company’s rules' },
  { icon: (c) => <DocIcon c={c} />, label: 'Checks your pay' },
];

export default function Welcome() {
  return (
    <Screen
      header={<TopBar />}
      footer={
        <>
          <Button label="Create account" onPress={() => router.push('/sign-in')} />
          <Button label="I already have an account" variant="text" onPress={() => router.push({ pathname: '/sign-in', params: { mode: 'back' } })} />
          {/* Audit #1: scans go to the AI reader, so "stays on your phone" can't cover everything. */}
          <T v="bodyTiny" c={color.sub} style={styles.privacy}>
            Your times and pay stay on your phone.{'\n'}Scans are read once by AI, never kept or shared.
          </T>
        </>
      }
    >
      <Gap h={24} />
      {/* Broken on the phrases: wrapping by width split "every / hour". */}
      <T v="h1">{'Know what you’re\nowed for every hour\nat the dock.'}</T>
      <Gap h={32} />
      <View style={styles.steps}>
        {STEPS.map((s) => (
          <IconRow key={s.label} icon={s.icon} label={s.label} />
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // The location screen's spacing for the same kind of rows.
  steps: { gap: 18 },
  privacy: { textAlign: 'center' },
});
