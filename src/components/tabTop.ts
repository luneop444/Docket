import { router } from 'expo-router';
import { useEffect, type RefObject } from 'react';
import type { ScrollViewInstance } from 'react-native';

/**
 * Tapping the tab you're already on takes it back to its first screen, then to the top, as on iOS. The tab bar
 * calls tapActiveTab; each tab screen listens for its own path (Screen does this for `tabs`).
 */
const listeners = new Map<string, Set<() => void>>();

export function tapActiveTab(href: string) {
  // A screen pushed over the tab: back to the tab's first screen. Already there: to the top.
  if (router.canDismiss()) {
    router.dismissAll();
    return;
  }
  listeners.get(href)?.forEach((f) => f());
}

export function useTabTop(href: string | null, ref: RefObject<ScrollViewInstance | null>) {
  useEffect(() => {
    if (!href) return;
    const f = () => ref.current?.scrollTo({ y: 0, animated: true });
    const set = listeners.get(href) ?? new Set();
    set.add(f);
    listeners.set(href, set);
    return () => {
      set.delete(f);
    };
  }, [href, ref]);
}
