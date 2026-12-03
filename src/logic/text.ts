/**
 * Keeps the last two words together with a non-breaking space, so a line never
 * ends with one word on its own. Only for text of 3+ words: two-word text
 * (a company name in a narrow tile) still needs to wrap. Works across pieces,
 * e.g. "for load {number}". Used by T for every piece of text; on the web,
 * TextWrap.web.tsx also balances headings and turns on text-wrap: pretty.
 */
export function noWidow<T>(children: T): T {
  const parts: unknown[] = Array.isArray(children) ? [...children] : [children];
  const text = parts.map((p) => (typeof p === 'string' || typeof p === 'number' ? String(p) : ' x ')).join('');
  if (text.trim().split(/\s+/).length < 3) return children;
  let seen = false;
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    if (typeof p !== 'string') {
      if (p !== null && p !== undefined && p !== false && p !== '') seen = true;
      continue;
    }
    for (let j = p.length - 1; j >= 0; j--) {
      if (!/\s/.test(p[j])) {
        seen = true;
      } else if (seen) {
        let k = j;
        while (k > 0 && /\s/.test(p[k - 1])) k--;
        parts[i] = p.slice(0, k) + '\u00A0' + p.slice(j + 1);
        return (Array.isArray(children) ? parts : parts[0]) as T;
      }
    }
  }
  return children;
}

/** Words that end in a full stop without ending a sentence. */
const ABBR = /(^|[\s.])(Inc|Co|Corp|Ltd|St|Ave|Dr|Mr|Mrs|Ms|No|vs|etc|approx|U\.S|[A-Z])\.$/;

/**
 * Edward's rule (3 Dec): a sentence never ends on a line it shares with the next one ("…at FedEx /
 * Freight. But 1h more…"). Each sentence starts its own line, and its last two words stay
 * together, so a sentence that wraps ends with at least two words, never one. Only text that is
 * all strings; links and other nested pieces keep their own flow.
 */
export function sentenceLines<T>(children: T): T {
  if (typeof children !== 'string') return children;
  const out: string[] = [];
  let start = 0;
  const re = /[.!?](?=\s+["“$(]?[A-Z0-9])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(children))) {
    const head = children.slice(start, m.index + 1);
    if (ABBR.test(head)) continue;
    out.push(head.trim());
    start = m.index + 1;
  }
  if (!out.length) return children;
  out.push(children.slice(start).trim());
  return out.map((s) => noWidow(s)).join('\n') as T;
}
