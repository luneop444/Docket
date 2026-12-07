import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import type { Claim } from '../logic/claims';
import { clock } from '../logic/format';
import { type } from '../theme/tokens';
import { Card, T } from './ui';

/**
 * Where the claim's times come from (concept, Edward 7 Dec): the facility, the fence round it
 * that the phone crossed, and when it crossed going in and coming out. The map here is drawn in
 * Apple Maps' dark style as a stand-in; the app would show the real map there.
 */
export function ClaimMap({ c }: { c: Claim }) {
  const [w, setW] = useState(0);
  const H = 188;
  const l = c.load;
  return (
    <Card style={styles.card}>
      <View style={{ height: H }} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))} accessible accessibilityLabel={`Map of ${l.name}: you arrived at ${clock(l.arrive)} and left at ${clock(l.leave)}.`}>
        {w ? <MapArt w={w} h={H} arrive={clock(l.arrive)} leave={clock(l.leave)} /> : null}
      </View>
      {/* The times are on the map where they happened, and in full on the claim sheet below, so
          the card only says where they come from. */}
      <View style={styles.body}>
        <T v="bodySmall">Your phone crossed the fence around {l.name} at its gate, going in and coming out.</T>
      </View>
    </Card>
  );
}

/** A dark map: blocks with their buildings, streets, the facility with trailers at its doors, the fence, and the gate. */
function MapArt({ w, h, arrive, leave }: { w: number; h: number; arrive: string; leave: string }) {
  const cx = w * 0.46, cy = h * 0.44;
  // The facility: a long warehouse, dock doors along its south face, the yard in front.
  const bw = 120, bh = 46, bx = cx - bw / 2, by = cy - bh / 2 - 6;
  const doors = Array.from({ length: 8 }, (_, i) => bx + 9 + i * 13.8);
  const r = h / 2 - 12;
  const gate = { x: cx + r * Math.cos(0.7), y: cy + r * Math.sin(0.7) };
  const road = h * 0.9;
  // Buildings in the blocks either side: footprints, as a map draws them.
  const blocks: [number, number, number, number][] = [
    [w * 0.02, h * 0.06, 34, 22], [w * 0.02, h * 0.3, 26, 30], [w * 0.11, h * 0.12, 18, 40],
    [w * 0.02, h * 0.58, 40, 20], [w * 0.12, h * 0.6, 16, 18],
    [w * 0.86, h * 0.05, 30, 26], [w * 0.88, h * 0.32, 24, 20], [w * 0.86, h * 0.56, 36, 24],
  ];
  return (
    <Svg width={w} height={h}>
      <Rect width={w} height={h} fill={MAP.land} />
      <Rect x={-8} y={-8} width={w * 0.215} height={road - 14} rx={8} fill={MAP.block} />
      <Rect x={w * 0.835} y={-8} width={w * 0.2} height={road - 14} rx={8} fill={MAP.block} />
      {blocks.map(([x, y, bw2, bh2]) => (
        <Rect key={`${x}-${y}`} x={x} y={y} width={bw2} height={bh2} rx={2} fill={MAP.house} />
      ))}
      <Rect x={-8} y={road + 10} width={w + 16} height={h} fill={MAP.block} />
      {/* Side streets, then the road the facility sits on, with its centre line. */}
      <Path d={`M${w * 0.235} -10 L${w * 0.235} ${road}`} stroke={MAP.road} strokeWidth={7} strokeLinecap="round" />
      <Path d={`M${w * 0.82} -10 L${w * 0.82} ${road}`} stroke={MAP.road} strokeWidth={7} strokeLinecap="round" />
      <Path d={`M-10 ${road} L${w + 10} ${road}`} stroke={MAP.road} strokeWidth={12} />
      <Path d={`M-10 ${road} L${w + 10} ${road}`} stroke={MAP.centre} strokeWidth={1} strokeDasharray="8 8" />
      {/* The yard, its parking stalls, and the drive to the road. */}
      <Rect x={bx - 12} y={by + bh} width={bw + 24} height={34} rx={4} fill={MAP.lot} />
      <G>
        {Array.from({ length: 10 }, (_, i) => (
          <Path key={i} d={`M${bx - 4 + i * 13.5} ${by + bh + 22} l0 10`} stroke={MAP.stall} strokeWidth={1} />
        ))}
      </G>
      <Path d={`M${gate.x} ${gate.y} L${gate.x} ${road}`} stroke={MAP.road} strokeWidth={7} strokeLinecap="round" />
      {/* The warehouse, its doors, and trailers backed up to three of them. */}
      <Rect x={bx} y={by} width={bw} height={bh} rx={3} fill={MAP.building} />
      <G>
        {doors.map((x) => (
          <Rect key={x} x={x} y={by + bh - 3} width={7} height={3} fill={MAP.door} />
        ))}
        {[1, 2, 5].map((i) => (
          <Rect key={`t${i}`} x={doors[i] - 1} y={by + bh + 1} width={9} height={18} rx={1.5} fill={MAP.trailer} />
        ))}
      </G>
      <SvgText x={cx} y={by + bh / 2 + 4} fill={MAP.placeLabel} fontSize={12} fontWeight="600" textAnchor="middle" fontFamily={type.bodyTiny.fontFamily}>
        Harbor Foods DC
      </SvgText>
      <SvgText x={w * 0.03} y={road - 10} fill={MAP.label} fontSize={10} fontFamily={type.bodyTiny.fontFamily}>
        Harbor Rd
      </SvgText>
      {/* The fence the phone watches, and the gate where it went in and came out. */}
      <Circle cx={cx} cy={cy} r={r} fill={MAP.fenceFill} stroke={MAP.fence} strokeWidth={1.5} strokeDasharray="5 5" />
      <Circle cx={gate.x} cy={gate.y} r={7} fill={MAP.pinHalo} />
      <Circle cx={gate.x} cy={gate.y} r={4.5} fill={MAP.pin} />
      <G>
        <Rect x={gate.x + 14} y={gate.y - 24} width={86} height={40} rx={10} fill={MAP.callout} />
        <SvgText x={gate.x + 24} y={gate.y - 8} fill={MAP.label} fontSize={11} fontFamily={type.bodyTiny.fontFamily}>
          In
        </SvgText>
        <SvgText x={gate.x + 92} y={gate.y - 8} fill={MAP.placeLabel} fontSize={11} fontWeight="600" textAnchor="end" fontFamily={type.bodyTiny.fontFamily}>
          {arrive}
        </SvgText>
        <SvgText x={gate.x + 24} y={gate.y + 8} fill={MAP.label} fontSize={11} fontFamily={type.bodyTiny.fontFamily}>
          Out
        </SvgText>
        <SvgText x={gate.x + 92} y={gate.y + 8} fill={MAP.placeLabel} fontSize={11} fontWeight="600" textAnchor="end" fontFamily={type.bodyTiny.fontFamily}>
          {leave}
        </SvgText>
      </G>
    </Svg>
  );
}

/** Apple Maps' dark palette, roughly: near-black land, raised grey blocks and buildings, lighter streets. */
const MAP = {
  land: '#1C1C1E',
  block: '#222224',
  house: '#2B2B2E',
  lot: '#26262A',
  stall: '#3A3A3E',
  building: '#3A3A3F',
  door: '#5E5E64',
  trailer: '#4A4A50',
  road: '#3C3C40',
  centre: '#55555A',
  fence: 'rgba(255,255,255,0.5)',
  fenceFill: 'rgba(255,255,255,0.035)',
  pin: '#FFFFFF',
  pinHalo: 'rgba(255,255,255,0.22)',
  callout: 'rgba(44,44,46,0.94)',
  label: '#8E8E93',
  placeLabel: '#E5E5EA',
};

const styles = StyleSheet.create({
  card: { padding: 0, overflow: 'hidden' },
  body: { paddingHorizontal: 20, paddingVertical: 16 },
});
