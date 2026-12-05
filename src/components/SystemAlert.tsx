/**
 * The iPhone's own location alerts, drawn for the web prototype (a browser can't show them). The
 * words are iOS's, with Docket's purpose strings from app.json; on a phone the real alerts show
 * instead (askLocation.ts). Dark mode, as the app is.
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useStore } from '../state/AppStore';
import { fontFamily } from '../theme/tokens';
import { Fake } from './ui';

const WHEN_IN_USE =
  'Docket notices when you pull into and leave the stops on your load, so it can time your detention. Location stays on your phone and is never shared with your company.';
const ALWAYS =
  'Choose Always Allow so Docket can start and stop your detention clock at the stops on your load, even when the app is closed. Location stays on your phone and is never shared with your company.';

export function SystemAlert() {
  const { ui, a } = useStore();
  const k = ui.locationAlert;
  if (!k) return null;
  const choose = (on: boolean) => {
    if (k === 'ask') a.setLocation(on ? 'always' : 'manual');
    a.locationAlert(null);
  };
  const buttons =
    k === 'ask'
      ? [
          { label: 'Allow Once', on: true },
          { label: 'Allow While Using App', on: true },
          { label: 'Don’t Allow', on: false },
        ]
      : [
          { label: 'Keep Only While Using', on: false },
          { label: 'Change to Always Allow', on: true },
        ];
  return (
    <View style={styles.scrim} accessibilityViewIsModal>
      <View style={styles.alert} accessibilityRole="alert">
        <View style={styles.body}>
          <Text style={styles.title}>
            {k === 'ask'
              ? 'Allow “Docket” to use your location?'
              : 'Allow “Docket” to also use your location even when you are not using the app?'}
          </Text>
          <Text style={styles.message}>{k === 'ask' ? WHEN_IN_USE : ALWAYS}</Text>
          <View style={styles.tag}>
            <Fake label="Web" />
          </View>
        </View>
        {buttons.map((b) => (
          <Pressable
            key={b.label}
            accessibilityRole="button"
            onPress={() => choose(b.on)}
            style={({ pressed }) => [styles.button, pressed && styles.pressed]}
          >
            <Text style={styles.label}>{b.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

// iOS alert metrics: 270 wide, 14 corner radius, 44pt buttons with hairline separators, the system
// blue for actions, 17 semibold title and 13 message.
const styles = StyleSheet.create({
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 60, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' },
  alert: { width: 270, borderRadius: 14, overflow: 'hidden', backgroundColor: 'rgba(37,37,37,0.97)' },
  body: { paddingTop: 19, paddingBottom: 18, paddingHorizontal: 16, alignItems: 'center', gap: 4 },
  title: { fontFamily: fontFamily.semibold, fontSize: 17, lineHeight: 22, color: '#fff', textAlign: 'center' },
  message: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: '#fff', textAlign: 'center' },
  tag: { marginTop: 6 },
  button: { height: 44, alignItems: 'center', justifyContent: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.18)' },
  pressed: { backgroundColor: 'rgba(255,255,255,0.08)' },
  label: { fontFamily: fontFamily.regular, fontSize: 17, color: '#0A84FF' },
});
