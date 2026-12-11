/**
 * The iPhone's own location alerts, drawn for the web prototype (a browser can't show them), with
 * no prototype tag so they read as the real thing (Edward, 5 Dec). The words are iOS's, with
 * Docket's purpose strings from app.json; on a phone the real alerts show
 * instead (askLocation.ts). Dark mode, as the app is.
 */
import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useReduceMotion } from './stepMotion';
import { useStore } from '../state/AppStore';
import { fontFamily } from '../theme/tokens';

const WHEN_IN_USE = 'Docket times your detention by noticing when you pull into and leave your stops. It’s never shared with your company.';
const ALWAYS = 'So Docket notices your stops even when it’s closed. It’s never shared with your company.';

export function SystemAlert() {
  const { ui } = useStore();
  const k = ui.locationAlert;
  if (!k) return null;
  return <Alert k={k} />;
}

/**
 * As iOS shows an alert: it fades in, settling from a touch larger, and fades out when answered,
 * before the answer takes effect (Edward, 8 Dec: it vanished in one frame).
 */
function Alert({ k }: { k: 'ask' | 'always' }) {
  const { a } = useStore();
  const reduce = useReduceMotion();
  const native = Platform.OS !== 'web';
  const [v] = useState(() => new Animated.Value(reduce ? 1 : 0));
  useEffect(() => {
    if (!reduce) Animated.timing(v, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  }, [v, reduce, native]);
  const choose = (on: boolean) => {
    const act = () => {
      if (k === 'ask') a.setLocation(on ? 'always' : 'manual');
      a.locationAlert(null);
    };
    if (reduce) return act();
    Animated.timing(v, { toValue: 0, duration: 200, easing: Easing.in(Easing.quad), useNativeDriver: native }).start(act);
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
    <Animated.View style={[styles.scrim, { opacity: v }]} accessibilityViewIsModal>
      <Animated.View style={[styles.alert, { transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1.1, 1] }) }] }]} accessibilityRole="alert">
        <View style={styles.body}>
          <Text style={styles.title}>
            {k === 'ask'
              ? 'Allow “Docket” to use your location?'
              : 'Allow “Docket” to also use your location even when you are not using the app?'}
          </Text>
          <Text style={styles.message}>{k === 'ask' ? WHEN_IN_USE : ALWAYS}</Text>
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
      </Animated.View>
    </Animated.View>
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
  button: { height: 44, alignItems: 'center', justifyContent: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.18)' },
  pressed: { backgroundColor: 'rgba(255,255,255,0.08)' },
  label: { fontFamily: fontFamily.regular, fontSize: 17, color: '#0A84FF' },
});
