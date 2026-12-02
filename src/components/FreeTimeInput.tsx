import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
  type ViewInstance,
} from "react-native";
import { durShort } from "../logic/format";
import { tick } from "../logic/haptics";
import { color, glassLift, type } from "../theme/tokens";
import { CheckIcon } from "./Icons";

/**
 * Free time (Luna, 2 Dec). The field is the wheel's chosen row: "2 hr 00 min", laid out exactly
 * as the wheels lay it out. Tap it and the other choices open above and below it while the
 * chosen row stays where it was, ringed while you edit. Tap the row (it shows a check) or anywhere
 * else to set it; nothing is saved while the wheels turn.
 *
 * Range: 0–4 hours. Free time at a dock is a contract number, almost always 1–3 hours (2 is the
 * common one), so a taller wheel only adds scrolling. Minutes go in 5s: contracts say 2 hours or
 * 90 minutes, never 2h 07m.
 */
const ROW = 52;
const SHOWN = 5;
const OPEN_H = ROW * SHOWN;
const HOURS = [0, 1, 2, 3, 4];
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);
const MAX = 4 * 60 + 55;
const web = Platform.OS === "web";

const snap = (m: number) => Math.min(MAX, Math.max(0, Math.round(m / 5) * 5));
const pad = (n: number) => String(n).padStart(2, "0");

export function FreeTimeInput({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (m: number) => void;
}) {
  const field = useRef<ViewInstance>(null);
  const [at, setAt] = useState<{ x: number; y: number; w: number } | null>(
    null,
  );
  const [draft, setDraft] = useState(() => snap(value ?? 120));
  const [grow] = useState(() => new Animated.Value(0));
  const shown = value == null ? null : snap(value);

  const open = () => {
    setDraft(snap(value ?? 120));
    tick();
    field.current?.measureInWindow((x, y, w) => {
      setAt({ x, y, w });
      grow.setValue(0);
      Animated.timing(grow, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
    });
  };
  const close = () => {
    onChange(draft);
    tick();
    Animated.timing(grow, {
      toValue: 0,
      duration: 160,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: false,
    }).start(() => setAt(null));
  };

  // The box grows from the field's height to the wheels' height, evenly up and down, so the
  // chosen row never moves.
  const height = grow.interpolate({
    inputRange: [0, 1],
    outputRange: [ROW, OPEN_H],
  });
  const lift = grow.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -(OPEN_H - ROW) / 2],
  });
  const inner = grow.interpolate({
    inputRange: [0, 1],
    outputRange: [-(OPEN_H - ROW) / 2, 0],
  });

  return (
    <View>
      <View ref={field} collapsable={false}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            shown == null
              ? "Free time, not set. Set"
              : `Free time ${durShort(shown)}. Change`
          }
          onPress={open}
          style={[styles.field, at && styles.hidden]}
        >
          <Columns
            h={shown == null ? null : Math.floor(shown / 60)}
            m={shown == null ? null : shown % 60}
          />
        </Pressable>
      </View>
      {shown == null ? <Text style={styles.hint}>Tap to set</Text> : null}

      {at ? (
        <Modal transparent visible animationType="none" onRequestClose={close}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={close}
            accessibilityLabel="Set free time"
          />
          <Animated.View
            style={[
              styles.pop,
              {
                left: at.x,
                top: Animated.add(at.y, lift),
                width: at.w,
                height,
              },
            ]}
          >
            <Animated.View style={[styles.popInner, { top: inner }]}>
              <View pointerEvents="none" style={styles.band} />
              <View style={styles.wheels}>
                <Wheel
                  items={HOURS}
                  value={Math.floor(draft / 60)}
                  unit="hr"
                  onChange={(nh) => setDraft((d) => nh * 60 + (d % 60))}
                />
                <Wheel
                  items={MINUTES}
                  value={draft % 60}
                  unit="min"
                  onChange={(nm) =>
                    setDraft((d) => Math.floor(d / 60) * 60 + nm)
                  }
                />
              </View>
              <LinearGradient
                pointerEvents="none"
                colors={[color.slab, color.photoClear]}
                style={[styles.fade, styles.fadeTop]}
              />
              <LinearGradient
                pointerEvents="none"
                colors={[color.photoClear, color.slab]}
                style={[styles.fade, styles.fadeBottom]}
              />
              {/* The chosen row's check sets it. */}
              <Pressable
                onPress={close}
                accessibilityRole="button"
                accessibilityLabel={`Set free time to ${durShort(draft)}`}
                style={styles.confirm}
              >
                <View style={styles.check}>
                  <CheckIcon c={color.bg} size={14} />
                </View>
              </Pressable>
            </Animated.View>
          </Animated.View>
        </Modal>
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
        <Text style={[styles.num, off && styles.numOff]}>{h ?? "–"}</Text>
        <Text style={[styles.unit, off && styles.numOff]}>hr</Text>
      </View>
      <View style={[styles.row, styles.col]}>
        <Text style={[styles.num, off && styles.numOff]}>
          {m == null ? "––" : pad(m)}
        </Text>
        <Text style={[styles.unit, off && styles.numOff]}>min</Text>
      </View>
    </View>
  );
}

function Wheel({
  items,
  value,
  unit,
  onChange,
}: {
  items: number[];
  value: number;
  unit: string;
  onChange: (v: number) => void;
}) {
  const ref = useRef<ScrollViewInstance>(null);
  const index = Math.max(0, items.indexOf(value));
  const [at, setAt] = useState(index);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Open on the value; after that the finger leads and the value follows.
  useEffect(() => {
    const id = setTimeout(
      () => ref.current?.scrollTo({ y: index * ROW, animated: false }),
      0,
    );
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clamp = (y: number) =>
    Math.max(0, Math.min(items.length - 1, Math.round(y / ROW)));
  const pick = (y: number) => {
    const i = clamp(y);
    ref.current?.scrollTo({ y: i * ROW, animated: true });
    if (items[i] !== value) onChange(items[i]);
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    const i = clamp(y);
    if (i !== at) {
      setAt(i);
      tick();
    }
    // The web has no momentum-end event: settle once the scrolling stops.
    if (web) {
      if (settle.current) clearTimeout(settle.current);
      settle.current = setTimeout(() => pick(y), 120);
    }
  };
  const step = (d: number) => {
    const i = Math.max(0, Math.min(items.length - 1, index + d));
    setAt(i);
    ref.current?.scrollTo({ y: i * ROW, animated: true });
    onChange(items[i]);
  };

  return (
    <View
      style={styles.col}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={`Free time, ${unit === "hr" ? "hours" : "minutes"}`}
      accessibilityValue={{ text: `${value} ${unit}` }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) =>
        step(e.nativeEvent.actionName === "increment" ? 1 : -1)
      }
    >
      <ScrollView
        ref={ref}
        style={[
          styles.scroller,
          web ? ({ scrollSnapType: "y mandatory" } as object) : null,
        ]}
        showsVerticalScrollIndicator={false}
        snapToInterval={ROW}
        decelerationRate="fast"
        onScroll={onScroll}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(e) => pick(e.nativeEvent.contentOffset.y)}
        onScrollEndDrag={(e) => {
          if (
            !e.nativeEvent.velocity ||
            Math.abs(e.nativeEvent.velocity.y) < 0.05
          )
            pick(e.nativeEvent.contentOffset.y);
        }}
        contentContainerStyle={styles.pad}
      >
        {items.map((n, i) => (
          <View
            key={n}
            style={[
              styles.row,
              web ? ({ scrollSnapAlign: "center" } as object) : null,
            ]}
          >
            <Text style={[styles.num, i !== at && styles.numOff]}>
              {unit === "min" ? pad(n) : n}
            </Text>
            <Text style={[styles.unit, i !== at && styles.unitOff]}>
              {unit}
            </Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  // Same squircle and height as the pay field.
  field: {
    height: ROW,
    borderRadius: 16,
    borderCurve: "continuous",
    backgroundColor: color.slab,
  },
  hidden: { opacity: 0 },
  hint: { ...type.bodyTiny, color: color.sub, marginTop: 6 },
  pop: {
    position: "absolute",
    overflow: "hidden",
    borderRadius: 16,
    borderCurve: "continuous",
    backgroundColor: color.slab,
    boxShadow: glassLift,
  },
  popInner: { position: "absolute", left: 0, right: 0, height: OPEN_H },
  // The chosen row: where the field was, ringed while you edit.
  band: {
    position: "absolute",
    left: 0,
    right: 0,
    top: (OPEN_H - ROW) / 2,
    height: ROW,
    borderRadius: 16,
    borderCurve: "continuous",
    backgroundColor: color.slab2,
    boxShadow: `inset 0 0 0 2px ${color.ink}`,
  },
  wheels: { flexDirection: "row", height: "100%" },
  col: { flex: 1 },
  scroller: { height: OPEN_H },
  pad: { paddingVertical: (OPEN_H - ROW) / 2 },
  row: {
    height: ROW,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  num: {
    ...type.numberS,
    color: color.ink,
    fontVariant: ["tabular-nums"],
    minWidth: 30,
    textAlign: "right",
  },
  numOff: { color: color.sub },
  unit: { ...type.bodyStrong, color: color.ink, minWidth: 34 },
  unitOff: { color: color.photoClear },
  fade: { position: "absolute", left: 0, right: 0, height: ROW * 1.4 },
  fadeTop: { top: 0 },
  fadeBottom: { bottom: 0 },
  // The check at the chosen row's right end sets it.
  confirm: {
    position: "absolute",
    right: 0,
    top: (OPEN_H - ROW) / 2,
    height: ROW,
    width: 56,
    alignItems: "center",
    justifyContent: "center",
  },
  check: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: color.ink,
    alignItems: "center",
    justifyContent: "center",
  },
});
