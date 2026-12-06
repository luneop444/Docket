import { useSyncExternalStore } from 'react';

/**
 * Claims that just changed: sent for the first time, checked by a settlement scan, or marked paid.
 * Claims lights each row (and scrolls a sent one into view) the next time it's on screen, so the
 * driver sees where each one went (Edward, 2 Dec; 6 Dec: a scan or Mark paid moved claims between
 * groups with no sign of which). They stay fresh until Claims has shown them (seen()).
 */
let fresh: ReadonlySet<string> = new Set();
const subs = new Set<() => void>();
const tell = () => subs.forEach((f) => f());

export function markFresh(ids: string | string[]) {
  fresh = new Set([...fresh, ...(Array.isArray(ids) ? ids : [ids])]);
  tell();
}

/** Claims has shown them: they stop being fresh a moment later, once the wash has played. */
export function seen() {
  if (!fresh.size) return;
  const shown = fresh;
  setTimeout(() => {
    if (fresh !== shown) return;
    fresh = new Set();
    tell();
  }, 4000);
}

export function useFresh(): ReadonlySet<string> {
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

/** Taken back (Undo after Mark paid): nothing changed, so nothing to light. */
export function unmarkFresh(id: string) {
  if (!fresh.has(id)) return;
  const next = new Set(fresh);
  next.delete(id);
  fresh = next;
  tell();
}
