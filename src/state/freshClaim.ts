import { useSyncExternalStore } from 'react';

/**
 * The claim just sent for the first time, for a few seconds: Claims scrolls it into view and
 * lights its row, so the driver sees where it went after the send flow closes (Edward, 2 Dec).
 */
let fresh: string | null = null;
const subs = new Set<() => void>();
const tell = () => subs.forEach((f) => f());

export function markFresh(id: string) {
  fresh = id;
  tell();
  setTimeout(() => {
    if (fresh !== id) return;
    fresh = null;
    tell();
  }, 4000);
}

export function useFresh(): string | null {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => {
        subs.delete(cb);
      };
    },
    () => fresh,
    () => fresh,
  );
}
