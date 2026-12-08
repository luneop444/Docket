import { Stack } from 'expo-router/js-stack';
import { View } from 'react-native';
import { color } from '../theme/tokens';
import { pagesMoving } from './pagePicture';
import { NO_PUSH } from './pushRoutes';
import { useReduceMotion } from './stepMotion';

/**
 * Web: the JavaScript stack, so a button that opens another page pushes it like iOS does: the
 * new page slides in from the right over the old one, which eases a third of the way left and
 * dims, and Back plays it in reverse. The native-style stack on the web can't animate, which
 * left every page change a hard cut (24 Nov). No swipe-back: there's no edge to swipe from
 * with a mouse or touchpad, and a drag on the page should scroll it.
 */
/** Whether this route is the bottom of the stack (the page the app opened on). */
function isFirst(navigation: { getState: () => { routes: { key: string }[] } }, key: string): boolean {
  return navigation.getState().routes[0]?.key === key;
}

export function AppStack() {
  const reduce = useReduceMotion();
  return (
    // Clipped: the stack parks the page underneath a screen's height below once it's covered,
    // and unclipped that made the whole document two screens tall, so a scroll anywhere moved
    // the page out from under the app (the scanned statement rode up off the top, 24 Nov).
    <View style={{ flex: 1, overflow: 'hidden' }}>
    <Stack
      // No page picture (the glass's) while a page slides: it's a long task that stalls the slide.
      screenListeners={{
        transitionStart: () => pagesMoving(1000),
        transitionEnd: () => pagesMoving(120),
      }}
      screenOptions={({ route, navigation }) => ({
        headerShown: false,
        // There's no header, but 'float' is what turns off the stack's "page" mode. In that mode,
        // when the stack fills the whole browser window (on a phone, never in the desktop frame),
        // each page only had a min-height and grew with its content, so a page's own ScrollView
        // never had a height to scroll in and nothing scrolled (Edward, 5 Dec, on his iPhone).
        headerMode: 'float',
        // The tabs and the launch redirect never slide. Welcome doesn't slide in when it's the first
        // page (the app opening), but the page pushed over it does: with Welcome's own 'none', the
        // stack took the push to Create account as a cut (Edward, 8 Dec).
        animation: reduce || route.name === '(tabs)' || route.name === 'index' || (NO_PUSH.has(route.name) && isFirst(navigation, route.key ?? '')) ? 'none' : 'slide_from_right',
        gestureEnabled: false,
        cardStyle: { backgroundColor: color.canvas },
      })}
    />
    </View>
  );
}
