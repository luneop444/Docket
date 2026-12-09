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
      screenOptions={({ route }) => ({
        headerShown: false,
        // There's no header, but 'float' is what turns off the stack's "page" mode. In that mode,
        // when the stack fills the whole browser window (on a phone, never in the desktop frame),
        // each page only had a min-height and grew with its content, so a page's own ScrollView
        // never had a height to scroll in and nothing scrolled (Edward, 5 Dec, on his iPhone).
        headerMode: 'float',
        // Setup handing over to the app (Save rules, then Today) fades in rather than cutting
        // (Edward, 8 Dec); the launch redirect and Welcome still just appear.
        animation: reduce ? 'none' : route.name === '(tabs)' ? 'fade' : NO_PUSH.has(route.name) ? 'none' : 'slide_from_right',
        // A step that replaces the one before it (the code, then your name) slides in like a push.
        animationTypeForReplace: 'push',
        gestureEnabled: false,
        cardStyle: { backgroundColor: color.canvas },
      })}
    />
    </View>
  );
}
