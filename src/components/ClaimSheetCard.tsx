import { StyleSheet, View } from 'react-native';
import { Button, Card, Gap, T } from './ui';
import { ShareIcon } from './Icons';
import { TimesHead } from './Slab';
import { type Claim } from '../logic/claims';
import { clock, dur, durShort, rateShort } from '../logic/format';
import { useStore } from '../state/AppStore';
import { currentClaimId } from '../state/currentClaim';
import { color, type } from '../theme/tokens';
import { RollText } from './RollText';
import { NOT_A_STOP, Tappable } from './Tappable';

/**
 * The claim sheet on the claim's page, in the stop summary's Times card (Edward, 6 Dec: "higher
 * fidelity"; the sheet should be editable): a head with the label and Edit, then label-and-value rows with a line between
 * each, the figure that matters last and bold. Top to bottom it reads as the sum: the times, the
 * policy, the time past free time, what that's owed. The facility, day and load are the page's
 * own header right above it, so they aren't repeated here.
 */
export function ClaimSheetCard({ c, onSend, again }: { c: Claim; /** Send claim sheet, on the sheet it sends (Edward, 6 Dec). */ onSend?: () => void; /** Sent already: the same button, quiet, as a fallback. */ again?: boolean }) {
  const { s, a } = useStore();
  const l = c.load;
  const r = s.rules;
  const hist = s.history.find((h) => h.id === c.id);
  const current = c.id === currentClaimId(s);
  const bol = current ? s.stop.bol : !!hist?.bol;
  // Paid claims are settled: their times stay as they were paid.
  const edit = c.stage === 'paid' ? undefined : current ? a.openFix : hist ? () => a.openFixLogged(c.id) : undefined;
  // The same breakdown as Today's card once you've left (Edward, 6 Dec: seven equal rows of
  // times, policy and facts read as a list, not as why it's that much). The times, then the
  // sum: at the dock, minus free time, is the detention at your rate. The amount itself is the
  // card above; the BOL is a fact about the sheet, so it's in the note.
  const rows: { k: string; v: string; strong?: boolean }[] = [
    { k: 'Times', v: `${clock(l.arrive)} – ${clock(l.leave)}` },
    { k: 'At the dock', v: dur(l.leave - l.arrive) },
    ...(c.c.minus ? [{ k: 'Off-duty break', v: dur(c.c.minus) }] : []),
    { k: r.start === 'appt' ? 'Free time from appointment' : 'Free time', v: durShort(r.free) },
    { k: `Detention at ${rateShort(r.rate)}`, v: dur(c.c.paidMin), strong: true },
  ];
  const card = (
    <Card>
      {edit ? (
        <TimesHead label="Claim sheet" onEdit={edit} />
      ) : (
        <T v="labelSmall" c={color.sub} style={styles.head} accessibilityRole="header" aria-level={2}>
          Claim sheet
        </T>
      )}
      {rows.map((x, i) => (
        <View key={x.k}>
          {i > 0 ? <View style={styles.divider} /> : null}
          <View style={[styles.line, i === rows.length - 1 && styles.last]} accessible accessibilityLabel={`${x.k}: ${x.v}`}>
            <T v="body" c={x.strong ? color.ink : color.sub} style={styles.flex}>
              {x.k}
            </T>
            {/* Rolls when a fixed time changes it, as the amount above does (Edward, 6 Dec: edited
                times swapped silently). */}
            <RollText text={x.v} style={[type[x.strong ? 'bodyStrong' : 'body'], { color: color.ink }]} />
          </View>
        </View>
      ))}
      <Gap h={12} />
      <T v="bodyTiny">{bol ? 'BOL added. ' : 'No BOL. '}Times are from your phone’s location.</T>
      {onSend ? (
        <>
          <Gap h={20} />
          <Button
            label="Send claim sheet"
            variant={again ? 'quiet' : 'primary'}
            icon={(cc) => <ShareIcon c={cc} size={18} />}
            onPress={onSend}
            // Quiet on the card's own grey would vanish: a step up from it.
            style={again ? { backgroundColor: color.slab2 } : undefined}
          />
        </>
      ) : null}
    </Card>
  );
  // The card is the times, so editing is on it, as on the stop summary: "Claim sheet · Edit",
  // and the whole card opens Fix a time.
  return edit ? (
    <Tappable accessible={false} focusable={false} {...NOT_A_STOP} onPress={edit} highlight="none" give={0.985}>
      {card}
    </Tappable>
  ) : (
    card
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // The stop summary's row: 14 above and below, baseline-aligned.
  line: { flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingVertical: 14 },
  last: { paddingBottom: 0 },
  divider: { height: 1, backgroundColor: color.line },
  // The head's height when there's no Edit pill, so the rows sit where they would with one.
  head: { height: 32, marginBottom: 8, lineHeight: 32 },
});
