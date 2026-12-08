/**
 * Mirrors the current stop into Docket's iOS Live Activity (Dynamic Island and
 * lock screen): starts it when a stop's free time begins, updates it when its
 * copy changes, and ends it once the stop is logged or cleared.
 *
 * Expo Go has no widget extension, so everything is guarded: if the native
 * module is missing, this renders nothing and does nothing.
 */
import { Asset } from 'expo-asset';
import { File, Paths } from 'expo-file-system';
import { useEffect, useRef, useState } from 'react';

import { islandCopy, type StepIcon } from '../logic/island';
import { sideEstimate, sideInset } from './Timeline';
import { placeOf } from '../logic/state';
import { stopCalc } from '../logic/stop';
import { useStore } from '../state/AppStore';
import type { DocketActivityProps } from '../widgets/DocketActivity';
import { useIslandStage } from './Chrome';

type Instance = {
  update: (p: DocketActivityProps) => Promise<void>;
  end: (policy?: 'default' | 'immediate', p?: DocketActivityProps) => Promise<void>;
};
type Factory = { start: (p: DocketActivityProps, url?: string) => Instance; getInstances: () => Instance[] };

let factory: Factory | null | undefined;
function getFactory(): Factory | null {
  if (factory !== undefined) return factory;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    factory = require('../widgets/DocketActivity').default as Factory;
  } catch {
    factory = null;
  }
  return factory;
}

/**
 * The widget can't read the app's bundled images, but it can read the App Group folder the two
 * share (group.app.docket.driver, set up by the expo-widgets plugin). So the logo is copied there
 * once, and the Live Activity is given its file:// URL. Empty if anything fails: the widget then
 * draws its lime bar instead.
 */
async function shareLogo(): Promise<string> {
  try {
    const group = Object.values(Paths.appleSharedContainers ?? {})[0];
    if (!group) return '';
    const [asset] = await Asset.loadAsync(require('../../assets/brand/mark-lime.png'));
    if (!asset.localUri) return '';
    const dest = new File(group, 'docket-mark.png');
    await new File(asset.localUri).copy(dest, { overwrite: true });
    return dest.uri;
  } catch {
    return '';
  }
}

/** The timeline's symbols by name, as the app's own (Icons: mappin, clock, checkmark, hourglass, dollarsign). */
const SF: Record<StepIcon, string> = { pin: 'mappin', clock: 'clock', check: 'checkmark', hourglass: 'hourglass', dollar: 'dollarsign' };

export function LiveActivityBridge() {
  const { s } = useStore();
  const stage = useIslandStage();
  const current = useRef<Instance | null>(null);
  const [mark, setMark] = useState('');
  useEffect(() => {
    if (getFactory()) shareLogo().then(setMark);
  }, []);
  const last = useRef('');

  const copy = islandCopy(stage, s.stop, s.now, s.rules, placeOf(s.load));
  // Real-clock timer only for a live stop; the demo clock runs a minute a second.
  let until = 0;
  let from = 0;
  if (copy && s.stop.live && s.stop.dayStart != null && (stage === 1 || stage === 2 || stage === 3)) {
    // A live stop counts minutes from its own day start, so this is exact.
    const c = stopCalc(s.stop, s.now, s.rules);
    until = s.stop.dayStart + c.freeEnd * 60000;
    from = s.stop.dayStart + c.start * 60000;
  }
  const props: DocketActivityProps | null = copy
    ? {
        compact: copy.compact, compactLime: copy.compactLime, label: copy.label,
        value: copy.value, valueLime: copy.valueLime, metaLabel: copy.metaLabel, meta: copy.meta,
        progress: copy.progress ?? -1, action: copy.action ?? '', line: copy.line, until, from, mark,
        // The timeline, flat: widget props can't be mapped over in SwiftUI.
        t1: copy.steps[0].time, t2: copy.steps[1].time, t3: copy.steps[2].time, t4: copy.steps[3].time,
        l1: copy.steps[0].label, l2: copy.steps[1].label, l3: copy.steps[2].label, l4: copy.steps[3].label,
        i1: SF[copy.steps[0].icon], i2: SF[copy.steps[1].icon], i3: SF[copy.steps[2].icon], i4: SF[copy.steps[3].icon],
        st1: copy.steps[0].state, st2: copy.steps[1].state, st3: copy.steps[2].state, st4: copy.steps[3].state,
        r1: copy.segs[0], r2: copy.segs[1], r3: copy.segs[2],
        // How far in the end nodes sit (Timeline, sideInset), less the node's half.
        pl: sideInset(sideEstimate(copy.steps[0].label, copy.steps[0].time)) - 15,
        pr: sideInset(sideEstimate(copy.steps[3].label, copy.steps[3].time)) - 15,
      }
    : null;
  const key = props ? JSON.stringify(props) : '';

  useEffect(() => {
    const f = getFactory();
    if (!f || key === last.current) return;
    last.current = key;
    try {
      if (!current.current) current.current = f.getInstances()[0] ?? null;
      const done = !props || stage === 5;
      if (done) {
        const a = current.current;
        current.current = null;
        if (a) a.end('default', props ?? undefined).catch(() => {});
        // Anything left over from an earlier launch goes too.
        for (const x of f.getInstances()) x.end('immediate').catch(() => {});
        return;
      }
      if (current.current) current.current.update(props).catch(() => {});
      else current.current = f.start(props, 'docket:///today');
    } catch {
      // Live Activities turned off in Settings, or not supported: carry on without.
    }
    // props is derived from key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, stage]);

  return null;
}
