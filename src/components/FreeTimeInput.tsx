import { useState } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { tick } from '../logic/haptics';
import { color, type } from '../theme/tokens';
import { Button } from './ui';
import { DRUM_H, DRUM_ROW, DrumBand, DrumColumn } from './Drum';
import { SYSTEM_SPRING_RN } from './spring';

/**
 * Free time (Luna, 2 Dec). The field is the wheel's chosen row: "2 hr 00 min", laid out exactly
 * as the wheels lay it out. Tap it and it opens in place, pushing the page down: the field stays
 * the one solid surface (ringed while you edit), and the other numbers turn on a drum above and
 * below it, tilting and fading into the page like the iPhone's wheels. Done (or a tap on the
 * ringed time) sets it and closes it. Nothing is saved while the wheels turn.
 *
 * Range (researched, 2 Dec): detention free time on a live load is a contract number, 2 hours
 * by far the most common, 1–3 hours the usual span. Dropped trailers get days, but that's the
 * trailer waiting, not the driver, so it isn't timed here. Hours 0–4 covers every live-load
 * contract with room to spare. Minutes in 15s: contracts say 1, 2, 2½ hours or 90 minutes.
 */
const ROW = DRUM_ROW;
/** Done's row: 8 above a small button (46). */
const DONE_H = 8 + 46;
const OPEN_H = DRUM_H;

const HOURS = [0, 1, 2, 3, 4];
const MINUTES = [0, 15, 30, 45];
const STEP = 15;
const MAX = 4 * 60 + 45;

const snap = (m: number) => Math.min(MAX, Math.max(0, Math.round(m / STEP) * STEP));
const pad = (n: number) => String(n).padStart(2, '0');

export function FreeTimeInput({ value, onChange }: { value: number | null; onChange: (m: number) => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => snap(value ?? 120));
  const [grow] = useState(() => new Animated.Value(0));
  const shown = value == null ? null : snap(value);

  // The system spring both ways, as the time wheels (WheelUnder) open and close. A 220ms ease-out
  // close started at full speed, so its first frame jumped 114pt (Edward, 5 Dec: "choppy").
  const animate = (to: 0 | 1, done?: () => void) =>
    Animated.spring(grow, { toValue: to, ...SYSTEM_SPRING_RN, restDisplacementThreshold: 0.002, restSpeedThreshold: 0.002, useNativeDriver: false }).start(done);

  const start = () => {
    setDraft(snap(value ?? 120));
    setOpen(true);
    tick();
    animate(1);
  };
  // The value is handed up once the wheels have closed: handing it up first re-rendered the whole
  // rules page in the close's first frame, which is where it jumped.
  const set = () => {
    tick();
    animate(0, () => {
      setOpen(false);
      onChange(draft);
    });
  };

  // The space grows to the wheels' height and pushes the page down; the chosen row slides to the
  // middle as it opens and back as it closes, and the drum fades in around it.
  const height = grow.interpolate({ inputRange: [0, 1], outputRange: [ROW, OPEN_H] });
  const inner = grow.interpolate({ inputRange: [0, 1], outputRange: [-(OPEN_H - ROW) / 2, 0] });
  const drum = grow.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 0.2, 1] });
  // The chosen numbers never go out: as the wheels fade, the closed row's own numbers fade in, in
  // the same place, so the two always add up to one (Edward, 5 Dec: they vanished for a moment
  // while it closed, between the wheels going and the row coming back).
  const held = grow.interpolate({ inputRange: [0, 0.4, 1], outputRange: [1, 0.8, 0] });

  return (
    <View>
      <Animated.View style={[styles.space, { height }]}>
        {open ? (
          <Animated.View style={[styles.inner, { top: inner }]}>
            <DrumBand />
            <Animated.View pointerEvents="none" style={[styles.held, { opacity: held }]}>
              <Columns h={Math.floor(draft / 60)} m={draft % 60} />
            </Animated.View>
            <Animated.View style={[styles.wheels, { opacity: drum }]}>
              <DrumColumn
                labels={HOURS.map(String)}
                index={Math.max(0, HOURS.indexOf(Math.floor(draft / 60)))}
                unit="hr"
                label="Free time, hours"
                valueText={`${Math.floor(draft / 60)} hr`}
                onChange={(i) => setDraft((d) => HOURS[i] * 60 + (d % 60))}
                onSet={set}
              />
              <DrumColumn
                labels={MINUTES.map(pad)}
                index={Math.max(0, MINUTES.indexOf(draft % 60))}
                unit="min"
                label="Free time, minutes"
                valueText={`${draft % 60} min`}
                onChange={(i) => setDraft((d) => Math.floor(d / 60) * 60 + MINUTES[i])}
                onSet={set}
              />
            </Animated.View>
          </Animated.View>
        ) : (
          <Pressable
            accessibilityRole="button"
            // The name holds the words shown, "1 hr 00 min" (WCAG 2.5.3); what tapping does is the hint.
            accessibilityLabel={shown == null ? 'Free time, not set' : `Free time, ${Math.floor(shown / 60)} hr ${pad(shown % 60)} min`}
            accessibilityHint={shown == null ? 'Set it' : 'Change it'}
            onPress={start}
            style={styles.closed}
          >
            <Columns h={shown == null ? null : Math.floor(shown / 60)} m={shown == null ? null : shown % 60} />
          </Pressable>
        )}
      </Animated.View>
      {open ? (
        // Done's row shrinks with the wheels: it vanished at the end of the close, and everything
        // under it jumped up 54pt in one frame.
        <Animated.View style={[styles.doneWrap, { height: grow.interpolate({ inputRange: [0, 1], outputRange: [0, DONE_H] }), opacity: drum }]}>
          <View style={styles.doneRow}>
            <Button label="Done" small onPress={set} />
          </View>
        </Animated.View>
      ) : shown == null ? (
        <Text style={styles.hint}>Tap to set</Text>
      ) : null}
    </View>
  );
}

/** "2 hr 00 min" in the same two columns the wheels use, so opening them doesn't shift a thing. */
function Columns({ h, m }: { h: number | null; m: number | null }) {
  const off = h == null;
  return (
    <View style={styles.wheels}>
      <View style={[styles.row, styles.col]}>
        <Text style={[styles.num, off && styles.numOff]}>{h ?? '–'}</Text>
        <Text style={[styles.unit, off && styles.numOff]}>hr</Text>
      </View>
      <View style={[styles.row, styles.col]}>
        <Text style={[styles.num, off && styles.numOff]}>{m == null ? '––' : pad(m)}</Text>
        <Text style={[styles.unit, off && styles.numOff]}>min</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  space: { overflow: 'hidden' },
  // Closed, it's the pay field's squircle.
  closed: { height: ROW, borderRadius: 16, borderCurve: 'continuous', backgroundColor: color.slab },
  inner: { position: 'absolute', left: 0, right: 0, height: OPEN_H },
  hint: { ...type.bodyTiny, color: color.sub, marginTop: 6 },
  wheels: { flexDirection: 'row', height: '100%' },
  col: { flex: 1 },
  row: { height: ROW, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  num: { ...type.numberS, color: color.ink, fontVariant: ['tabular-nums'], minWidth: 30, textAlign: 'right' },
  numOff: { color: color.sub },
  // A unit sits back from its number, as "/hr" in the rate field: regular and grey. It was
  // semibold, heavier than the digits beside it (Edward, 7 Dec).
  unit: { ...type.body, color: color.sub, minWidth: 34 },
  unitOff: { color: color.photoClear },
  doneWrap: { overflow: 'hidden' },
  // Where the chosen row sits inside the open wheels: the middle.
  held: { position: 'absolute', left: 0, right: 0, top: (OPEN_H - ROW) / 2, height: ROW },
  doneRow: { marginTop: 8 },
});
