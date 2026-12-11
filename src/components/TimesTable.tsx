import { StyleSheet, Text, View } from 'react-native';
import { T } from './ui';
import { color, fontFamily } from '../theme/tokens';

/**
 * The times table: your phone's times, with the BOL's beside them when there is one. One table
 * for the stop summary and the BOL's read, so checking the photo looks like what it saves into
 * (Edward, 8 Dec: the BOL read was its own layout and read as slop).
 */
export function TimesColumns({ second = 'BOL' }: { second?: string }) {
  return (
    <View style={styles.thead} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <View style={styles.flex} />
      <T v="bodySmall" c={color.sub} style={styles.col}>
        Yours
      </T>
      <T v="bodySmall" c={color.sub} style={styles.col}>
        {second}
      </T>
    </View>
  );
}

export function TimesRow({
  k,
  yours,
  bol,
  was,
  off,
  strong,
  last,
  spoken,
}: {
  k: string;
  yours: string;
  /** Left out when there's no BOL column. */
  bol?: string;
  /** Your original time, struck through, when you fixed it. */
  was?: string;
  /** The BOL's differs by more than 15 minutes: in the flag colour. */
  off?: boolean;
  strong?: boolean;
  last?: boolean;
  spoken: string;
}) {
  const v = strong ? 'bodyStrong' : 'body';
  return (
    <View style={[styles.line, last && styles.lineLast]} accessible role="group" accessibilityLabel={`${k}: ${spoken}`}>
      <T v="body" c={strong ? color.ink : color.sub} style={styles.flex}>
        {k}
      </T>
      <T v={v} c={color.ink} style={styles.col}>
        {was ? <Text style={styles.struck}>{`${was} `}</Text> : null}
        {yours}
      </T>
      {bol === undefined ? null : (
        <T v={v} c={bol === '—' ? color.sub : off ? color.flag : color.ink} style={styles.col}>
          {bol}
        </T>
      )}
    </View>
  );
}

export const TimesDivider = () => <View style={styles.divider} />;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // Today's row (today.tsx line): 14 above and below, baseline-aligned.
  line: { flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingVertical: 14 },
  lineLast: { paddingBottom: 0 },
  divider: { height: 1, backgroundColor: color.line },
  thead: { flexDirection: 'row', gap: 12, paddingBottom: 8 },
  // Room for a weekday ("Tue 12:25 AM"); each time sits under its heading.
  col: { width: 96, textAlign: 'right', fontVariant: ['tabular-nums'] },
  struck: { fontFamily: fontFamily.regular, color: color.sub, textDecorationLine: 'line-through' },
});
