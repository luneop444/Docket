/**
 * Asking for location the way iOS means it to be asked (Edward, 5 Dec; Apple HIG, Accessing
 * private data): the system's own alert, at the moment it's needed, with no custom screen in front.
 * - When you first reach Today after setup: Docket can't notice a stop without it, so this is the
 *   moment it's needed. The alert offers While Using; that's enough to start.
 * - At your first stop, once you've said it's real: the upgrade to Always, so Docket notices the
 *   next one with the app closed. iOS only offers Always as a second step.
 * A custom screen before the alert may only lead to it (one button, no "Not now", App Review
 * 5.1.1(iv)), and the alert's own text already says why, so there is none.
 *
 * On the web the prototype draws the alert (ui.locationAlert), since a browser can't show iPhone's.
 */
import * as Location from 'expo-location';
import { Linking, Platform } from 'react-native';
import { askBackground, askNotifications } from './background';
import type { useStore } from './AppStore';

type Actions = ReturnType<typeof useStore>['a'];
const NATIVE = Platform.OS !== 'web';

/** Once per session: a driver who chose already isn't asked again on the next visit to Today. */
let asked = false;

/** First time on Today with location never decided: the system alert. */
export async function askLocationOnce(a: Actions): Promise<void> {
  if (asked) return;
  asked = true;
  if (!NATIVE) return a.locationAlert('ask');
  try {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    a.setLocation(granted ? 'always' : 'manual');
  } catch {
    a.setLocation('manual');
  }
}

/**
 * "Turn on location" after it was turned down. iOS won't show its alert twice, so on a phone it's
 * Settings; the prototype shows its drawn alert again.
 */
export async function turnOnLocation(a: Actions): Promise<void> {
  if (!NATIVE) return a.locationAlert('ask');
  const now = await Location.getForegroundPermissionsAsync().catch(() => null);
  if (now?.canAskAgain) {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (granted) a.setLocation('always');
    return;
  }
  await Linking.openSettings();
}

let upgraded = false;
/** Your first real stop: the system's Always upgrade, then reminders, one after the other. */
export async function askAlwaysOnce(a: Actions): Promise<void> {
  if (upgraded) return;
  upgraded = true;
  if (!NATIVE) return a.locationAlert('always');
  await askBackground();
  await askNotifications();
}
