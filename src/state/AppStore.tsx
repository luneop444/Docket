import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { done, tick } from '../logic/haptics';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ASK_AFTER_MIN, demoLoad, demoState, type DemoState } from '../logic/demo';
import type { Rules } from '../logic/detention';
import type { LatLon } from '../logic/geo';
import { claimsOf, type ClaimEvent } from '../logic/claims';
import { toLogged, upsert, type LoggedStop } from '../logic/history';
import { SIM_MINUTES_PER_SECOND, START_NOW } from '../logic/sampleData';
import { demoClaimLoad } from './demoClaim';
import { currentClaimId } from './currentClaim';
import { markFresh, unmarkFresh } from './freshClaim';
import { router } from 'expo-router';
import {
  parseState,
  freshState,
  loadAppt,
  placeOf,
  setsStopsOnce,
  STORAGE_KEY,
  type AppState,
  type LocationMode,
} from '../logic/state';
import { applyFix, type BolTimes, freshStop, simStopId, startLiveStop, stepFix, stopCalc, stopNow, type FixDraft, type FixKey } from '../logic/stop';
import { clockBare } from '../logic/format';

/** What sending a message does to the claims it's about. */
export type MessageStep = 'sent' | 'asked' | 'payroll';

export type Sheet =
  | { kind: 'message'; text: string; ids: string[]; step: MessageStep }
  /** `id`: fixing a stop already in history, not the live one. */
  | { kind: 'fix'; draft: FixDraft; id?: string }
  /** Location says the driver drove away from a live stop: confirm the time (epoch ms). */
  | { kind: 'left'; at: number }
  | null;

/** UI-only state. Not persisted (the BOL photo stays in memory only, like v1). */
interface Ui {
  expanded: boolean;
  lock: boolean;
  sheet: Sheet;
  toast: string | null;
  /** The toast offers Undo (a removed stop). */
  toastUndo: boolean;
  /** "Started at Harbor Foods 1:48 · Fix · Undo" after an automatic start (Figma E1). */
  undo: string | null;
  /** Figma E4: "Hey Siri, I checked in" shown over the lock screen. */
  siri: boolean;
  photoUri: string | null;
  /** "Still here" on the left-the-stop question: don't ask again before this time (epoch ms). */
  leftSnooze: number;
  /** The arrival question was closed for the stop that arrived at this minute; Today offers it again. */
  arrivalHiddenAt?: number | null;
  /** Web prototype: the iPhone's own location alert, drawn, since a browser can't show it. */
  locationAlert?: 'ask' | 'always' | null;
  /**
   * Your times, open: the timeline card grown to fill the screen. `from` is where the card was,
   * in window points, so it can grow from there and go back to it.
   */
  times: { from: { x: number; y: number; w: number; h: number } } | null;
}

const UNDO_SECONDS = 10;

/** Keep a finished live stop in the history (prototype stops aren't kept). */
function saveToHistory(s: AppState): AppState {
  const place = placeOf(s.load);
  const entry = s.stop.phase === 'logged' ? toLogged(s.stop, place.name, place.load) : null;
  return entry ? { ...s, history: upsert(s.history, entry) } : s;
}

const remember = (places: string[], name: string) => (places.includes(name) ? places : [...places, name]);

const freshUi = (): Ui => ({ expanded: false, lock: false, sheet: null, toast: null, toastUndo: false, undo: null, siri: false, photoUri: null, leftSnooze: 0, times: null });

function useActions(setS: (fn: (s: AppState) => AppState) => void, setUi: (fn: (u: Ui) => Ui) => void, sRef: { current: AppState }) {
  const timers = useRef<{
    toast?: ReturnType<typeof setTimeout>;
    island?: ReturnType<typeof setTimeout>;
    undo?: ReturnType<typeof setTimeout>;
  }>({});
  // The last removed stop, its marks and claim steps, for the toast's Undo.
  const removed = useRef<{ h: LoggedStop; at: number; mark: unknown; log: unknown } | null>(null);
  /** A claim just marked paid, with its log from before, for the toast's Undo. */
  const unpaid = useRef<{ id: string; log: unknown } | null>(null);

  return useMemo(() => {
    const toast = (t: string, undoable = false, ms?: number) => {
      setUi((u) => ({ ...u, toast: t, toastUndo: undoable }));
      clearTimeout(timers.current.toast);
      // Long enough to reach Undo; a plain toast is gone in 2.6s.
      timers.current.toast = setTimeout(() => setUi((u) => ({ ...u, toast: null, toastUndo: false })), ms ?? (undoable ? 6000 : 2600));
    };
    const flashIsland = () => {
      setUi((u) => ({ ...u, expanded: true }));
      clearTimeout(timers.current.island);
      timers.current.island = setTimeout(() => setUi((u) => ({ ...u, expanded: false })), 2600);
    };

    return {
      toast,
      flashIsland,
      setExpanded: (expanded: boolean) => setUi((u) => ({ ...u, expanded })),
      setLock: (lock: boolean) => setUi((u) => ({ ...u, lock })),
      setPhoto: (photoUri: string | null) => setUi((u) => ({ ...u, photoUri })),
      closeSheet: () => setUi((u) => ({ ...u, sheet: null })),
      /** Close the arrival question without answering it (its X, or dragged down). */
      hideArrival: (at: number | null) => setUi((u) => ({ ...u, arrivalHiddenAt: at })),
      showArrival: () => setUi((u) => ({ ...u, arrivalHiddenAt: null })),
      setSheetText: (text: string) =>
        setUi((u) => (u.sheet?.kind === 'message' ? { ...u, sheet: { ...u.sheet, text } } : u)),

      /* onboarding */
      setName: (name: string) => setS((s) => ({ ...s, name: name.trim() || null })),
      /** Sign-in: the number first, then the code. A new number on this phone starts unverified. */
      setPhone: (phone: string | null) => setS((s) => ({ ...s, phone, signedIn: false })),
      verify: () => setS((s) => ({ ...s, signedIn: true })),
      setFleetContact: (to: string) => setS((s) => ({ ...s, fleetContact: to.trim() || null })),
      /** A new number from Account, after its code: the driver stays signed in. */
      changePhone: (phone: string) => setS((s) => ({ ...s, phone })),
      /** Sign out: back to Welcome. The driver's stops and rules stay on the phone for next time. */
      signOut: () => setS((s) => ({ ...s, signedIn: false })),
      /** The company only: its rules are the driver's to enter, never filled in from made-up presets. */
      pickCompany: (name: string, custom: boolean) =>
        setS((s) => ({ ...s, company: name, customCompany: custom, rulesConfirmed: s.company === name && s.rulesConfirmed })),
      /** The driver set every rule: setup is done and pay can be worked out. */
      confirmRules: () => setS((s) => ({ ...s, rulesConfirmed: true, onboarded: true })),
      setPay: (pay: AppState['pay']) => setS((s) => ({ ...s, pay })),
      setRulesCheck: (rulesCheck: AppState['rulesCheck']) => setS((s) => ({ ...s, rulesCheck })),
      /** Also switches an existing load between one-off and every-run. */
      setLoadStyle: (loadStyle: AppState['loadStyle']) =>
        setS((s) => ({
          ...s,
          loadStyle,
          // "A mix of both" keeps whatever the current load already is.
          load: s.load && loadStyle !== 'mix' ? { ...s.load, recurring: setsStopsOnce(loadStyle) } : s.load,
        })),
      setRule: <K extends keyof Rules>(k: K, v: Rules[K]) => setS((s) => ({ ...s, rules: { ...s.rules, [k]: v } })),
      setLocation: (location: LocationMode) => setS((s) => ({ ...s, location })),
      /** Show (web) or close the drawn system location alert. */
      locationAlert: (k: 'ask' | 'always' | null) => setUi((u) => ({ ...u, locationAlert: k })),


      /* loads */
      startWatching: (load: AppState['load']) => setS((s) => ({ ...s, load })),

      /* today's stop */
      /** Prototype control standing in for the geofence seeing you pull in. */
      pullIn: (asKnown?: boolean) => {
        const s = sRef.current;
        // Demo only: with no load yet, the stop runs on the sample load, so it has a place name.
        const load = demoLoad(s);
        const place = placeOf(load);
        const known = asKnown ?? s.knownPlaces.includes(place.name);
        // Somewhere new, Docket asks after 30 min parked; the clock still counts from pulling in.
        const arrive = known ? START_NOW + 1 : START_NOW + 1 - ASK_AFTER_MIN;
        setS((x) => ({
          ...x,
          load,
          knownPlaces: known ? remember(x.knownPlaces, place.name) : x.knownPlaces.filter((n) => n !== place.name),
          // Its own id, so a claim made from it never picks up an earlier stop's steps (simStopId).
          stop: { ...freshStop(), id: simStopId(), phase: known ? 'dock' : 'arriving', arrive, appt: loadAppt(load) },
          now: START_NOW + 1,
          islandAlerted: false,
        }));
        if (known) {
          // E1: confirmed here before, so the clock starts with no question. Undo stays up for 10 s.
          setUi((u) => ({ ...u, undo: `Started at ${place.short} ${clockBare(arrive)}` }));
          clearTimeout(timers.current.undo);
          timers.current.undo = setTimeout(() => setUi((u) => ({ ...u, undo: null })), UNDO_SECONDS * 1000);
          flashIsland();
        }
      },
      /**
       * Real: the driver taps "I'm here" (or location sees them pull in, `auto`)
       * and the stop is timed with the phone's clock. An automatic start shows Undo (Figma E1).
       */
      arriveNow: (auto = false, atMs?: number) => {
        // Location can report twice before the stop shows as started.
        if (auto && sRef.current.stop.phase !== 'idle') return;
        // Background location passes when it saw the driver pull in.
        const ms = atMs ?? Date.now();
        const place = placeOf(sRef.current.load);
        setS((s) => {
          const stop = startLiveStop(ms, loadAppt(s.load));
          return {
            ...s,
            stop,
            now: stopNow(stop, s.now, ms),
            islandAlerted: false,
            knownPlaces: remember(s.knownPlaces, place.name),
          };
        });
        clearTimeout(timers.current.undo);
        if (auto) {
          const at = new Date(ms);
          setUi((u) => ({ ...u, undo: `Started at ${place.short} ${clockBare(at.getHours() * 60 + at.getMinutes())}` }));
          timers.current.undo = setTimeout(() => setUi((u) => ({ ...u, undo: null })), UNDO_SECONDS * 1000);
        } else {
          setUi((u) => ({ ...u, undo: null }));
        }
        flashIsland();
      },
      /** Remember where a facility is, for noticing the next visit. */
      savePlace: (name: string, at: LatLon) =>
        setS((s) => ({ ...s, placeCoords: { ...s.placeCoords, [name]: at } })),
      /** Location saw the driver leave a live stop. */
      askLeft: (at: number) =>
        setUi((u) => (u.sheet || Date.now() < u.leftSnooze ? u : { ...u, sheet: { kind: 'left', at } })),
      /** "Still here": the yard is big or GPS wandered. Don't ask again for 15 minutes. */
      stillHere: () => setUi((u) => ({ ...u, sheet: null, leftSnooze: Date.now() + 15 * 60000 })),
      /** C2 "Yes, start the clock": remembers the place for next time. */
      confirmArrival: () => {
        setS((s) => ({
          ...s,
          stop: { ...s.stop, phase: 'dock' },
          knownPlaces: remember(s.knownPlaces, placeOf(s.load).name),
        }));
        done();
        flashIsland();
      },
      /** C2 "Not a stop" or E1 "Undo": back to watching, nothing logged. */
      cancelArrival: () => {
        setS((s) => ({ ...s, stop: freshStop(), now: START_NOW }));
        setUi((u) => ({ ...u, undo: null, expanded: false }));
        clearTimeout(timers.current.undo);
      },
      dismissUndo: () => {
        setUi((u) => ({ ...u, undo: null }));
        clearTimeout(timers.current.undo);
      },
      checkIn: () => {
        setS((s) => ({ ...s, stop: { ...s.stop, checkin: Math.round(stopNow(s.stop, s.now, Date.now())) } }));
        done();
      },
      /** E4: App Intent stand-in. Same safety net as everywhere else: Undo. */
      siriCheckIn: () => {
        setS((s) => ({ ...s, stop: { ...s.stop, checkin: Math.round(stopNow(s.stop, s.now, Date.now())) } }));
        setUi((u) => ({ ...u, siri: true }));
        done();
      },
      undoCheckIn: () => {
        setS((s) => ({ ...s, stop: { ...s.stop, checkin: null } }));
        setUi((u) => ({ ...u, siri: false }));
      },
      closeSiri: () => setUi((u) => ({ ...u, siri: false })),
      /** Prototype only: a live stop runs on the real clock and can't be skipped. */
      skip: (m: number) => setS((s) => (s.stop.live ? s : { ...s, now: s.now + m })),
      /** Leave the stop, now or at the time location noticed (epoch ms). */
      leave: (atMs?: number) => {
        setS((s) => {
          const now = stopNow(s.stop, s.now, atMs ?? Date.now());
          return { ...s, now, stop: { ...s.stop, leave: Math.max(Math.round(now), (s.stop.arrive ?? 0) + 1), phase: 'left' } };
        });
        setUi((u) => ({ ...u, undo: null, sheet: u.sheet?.kind === 'left' ? null : u.sheet }));
        done();
        flashIsland();
      },
      /**
       * A stop done inside free time: nothing to claim, so Done saves it to your stops and Today
       * goes back to watching for the next one. Leaving it on screen read as Done not working
       * (Edward, 5 Dec). The day's load is finished with it, unless it repeats (same stops).
       */
      /**
       * Not sending the claim now: the stop is already logged with its claim, so Today goes back to
       * watching and the claim waits in Claims (shown there, lit), with a reminder before the usual
       * deadline.
       */
      sendLater: () => {
        setS(retireStop);
        toast('It’s here when you’re ready to send it.');
      },
      finishStop: () => {
        setS((s) => {
          const saved = saveToHistory({ ...s, stop: { ...s.stop, bol: false, phase: 'logged' } });
          return { ...saved, stop: freshStop(), load: s.load?.recurring ? s.load : null };
        });
        done();
      },
      /**
       * Detention just started while the app is open. On a phone the scheduled notification says
       * this (stopReminders); the web preview can't send one, so it shows here, long enough to read.
       */
      detentionStarted: () => toast('Detention started. Get your BOL signed with in and out times before you leave.', false, 6000),
      logStop: (bol: boolean, bolTimes?: BolTimes) => {
        setS((s) => saveToHistory({ ...s, stop: { ...s.stop, bol, bolTimes, phase: 'logged' } }));
        done();
        flashIsland();
      },
      /** Prototype: jump straight to one Home state, for links and screenshots (?state=). */
      demo: (state: DemoState) => {
        setS((x) => demoState(x, state));
        setUi(() => freshUi());
      },
      restartStop: () => {
        setS((s) => ({ ...s, stop: freshStop(), now: START_NOW }));
        setUi((u) => ({ ...u, photoUri: null }));
      },
      /** Grow the timeline card into Your times, from where it sits (window points). */
      openTimes: (from: { x: number; y: number; w: number; h: number }) => {
        tick();
        setUi((u) => ({ ...u, undo: null, sheet: null, times: { from } }));
      },
      closeTimes: () => setUi((u) => ({ ...u, times: null })),
      /**
       * Save Your times. Only what changed is written; the location's own times stay on record
       * (applyFix keeps them the first time anything moves), as with Fix a time.
       */
      saveTimes: (d: FixDraft) => {
        const st = sRef.current.stop;
        const changed = d.arrive !== st.arrive || d.brk !== (st.brk || 0) || (d.checkin ?? null) !== (st.checkin ?? null) || (d.leave ?? null) !== (st.leave ?? null);
        if (!changed) return;
        setS((s) => saveToHistory({ ...s, stop: applyFix(s.stop, d) }));
        done();
        toast('Times saved. Your location’s times stay on record.');
      },
      openFix: () => {
        const st = sRef.current.stop;
        setUi((u) => ({
          ...u,
          undo: null,
          sheet: { kind: 'fix', draft: { arrive: st.arrive ?? 0, leave: st.leave, brk: st.brk || 0 } },
        }));
      },
      /** Fix a stop already in history: the same sheet, with a row for the day you left. */
      openFixLogged: (id: string) => {
        const h = sRef.current.history.find((x) => x.id === id);
        if (!h) return;
        setUi((u) => ({ ...u, undo: null, sheet: { kind: 'fix', id, draft: { arrive: h.arrive, leave: h.leave, brk: h.brk } } }));
      },
      fixStep: (k: FixKey, dir: 1 | -1) => {
        tick();
        setUi((u) => (u.sheet?.kind === 'fix' ? { ...u, sheet: { ...u.sheet, draft: stepFix(u.sheet.draft, k, dir) } } : u));
      },
      saveFix: (d: FixDraft, id?: string) => {
        if (id) {
          setS((s) => ({
            ...s,
            history: s.history.map((h) => (h.id === id ? { ...h, arrive: d.arrive, leave: d.leave ?? h.leave, brk: d.brk } : h)),
          }));
          setUi((u) => ({ ...u, sheet: null }));
          done();
          toast('Time fixed.');
          return;
        }
        setS((s) => saveToHistory({ ...s, stop: applyFix(s.stop, d) }));
        setUi((u) => ({ ...u, sheet: null }));
        done();
        toast('Time fixed. The GPS time stays on record.');
      },

      /* claims */
      /** Add a step to claims, by id. A sample claim's made-up steps are kept underneath it. */
      addClaimEvents: (evs: Record<string, ClaimEvent>) => {
        setS((s) => {
          const cs = claimsOf(s.history, s.rules, s.claims, demoClaimLoad(s));
          const claims = { ...s.claims };
          for (const [id, e] of Object.entries(evs)) {
            claims[id] = [...(claims[id] ?? cs.find((c) => c.id === id)?.events ?? []), e];
          }
          return { ...s, claims };
        });
      },
      markClaimPaid: (id: string) => {
        setS((s) => {
          const c = claimsOf(s.history, s.rules, s.claims, demoClaimLoad(s)).find((x) => x.id === id);
          removed.current = null;
          unpaid.current = { id, log: s.claims[id] };
          return { ...s, claims: { ...s.claims, [id]: [...(s.claims[id] ?? c?.events ?? []), { k: 'paid', at: Date.now() }] } };
        });
        done();
        // Lit in Paid when Claims is next on screen.
        markFresh(id);
        // One tap closes it at the full amount, so it can be taken back (Edward, 6 Dec: a pill now).
        toast('Marked paid.', true);
      },
      openClaimMessage: (ids: string[], step: MessageStep, text: string) =>
        setUi((u) => ({ ...u, sheet: { kind: 'message', text, ids, step } })),
      /** The message went out: each claim it was about moves on a step. */
      claimMessageSent: (ids: string[], step: MessageStep) => {
        // Sent before? Then this is a resend.
        const before = claimsOf(sRef.current.history, sRef.current.rules, sRef.current.claims, demoClaimLoad(sRef.current));
        const again = ids.some((id) => before.find((x) => x.id === id)?.events.some((e) => e.k === 'sent'));
        setS((s) => {
          const cs = claimsOf(s.history, s.rules, s.claims, demoClaimLoad(s));
          const claims = { ...s.claims };
          for (const id of ids) {
            const c = cs.find((x) => x.id === id);
            claims[id] = [...(claims[id] ?? c?.events ?? []), { k: step, at: Date.now() }];
          }
          const next = { ...s, claims };
          // The first send of the stop on Today's claim ends that stop (retireStop).
          const cur = currentClaimId(s);
          return step === 'sent' && !again && cur && ids.includes(cur) ? retireStop(next) : next;
        });
        done();
        setUi((u) => ({ ...u, sheet: null }));
        // The first send lands on Claims with the claim lit, wherever it was sent from. (The
        // page it was sent from may no longer have the claim to watch: the stop just ended.)
        if (step === 'sent' && !again && ids[0]) {
          markFresh(ids[0]);
          if (router.canDismiss()) router.dismissAll();
          router.navigate('/paycheck');
        }
        toast(step === 'sent' ? (again ? 'Sent again' : 'Claim sent') : step === 'asked' ? 'Asked. Docket checks the next settlement for it.' : 'Sent to payroll. Your dated record is saved.');
      },
      /** Take a logged stop out of the claims (a test tap, a stop that wasn't one). */
      // One tap, then Undo (Apple prefers undo to "are you sure"): the stop, its marks and its
      // claim steps come back where they were.
      removeLogged: (id: string) => {
        setS((s) => {
          const at = s.history.findIndex((h) => h.id === id);
          unpaid.current = null;
          if (at >= 0) removed.current = { h: s.history[at], at, mark: (s.marks as Record<string, unknown>)[id], log: s.claims[id] };
          const { [id]: _gone, ...marks } = s.marks;
          const { [id]: _log, ...claims } = s.claims;
          return { ...s, history: s.history.filter((h) => h.id !== id), marks, claims };
        });
        toast('Stop removed.', true);
      },
      undoRemove: () => {
        const r = removed.current;
        removed.current = null;
        clearTimeout(timers.current.toast);
        setUi((u) => ({ ...u, toast: null, toastUndo: false }));
        // The toast's Undo after Mark paid: the claim's log as it was.
        const p = unpaid.current;
        unpaid.current = null;
        if (p) {
          unmarkFresh(p.id);
          setS((s) => {
            const claims = { ...s.claims } as Record<string, unknown>;
            if (p.log === undefined) delete claims[p.id];
            else claims[p.id] = p.log;
            return { ...s, claims: claims as typeof s.claims };
          });
          return;
        }
        if (!r) return;
        setS((s) => {
          const history = [...s.history];
          history.splice(Math.min(r.at, history.length), 0, r.h);
          return {
            ...s,
            history,
            marks: r.mark === undefined ? s.marks : ({ ...s.marks, [r.h.id]: r.mark } as typeof s.marks),
            claims: r.log === undefined ? s.claims : ({ ...s.claims, [r.h.id]: r.log } as typeof s.claims),
          };
        });
      },
      setSort: (sort: AppState['sort']) => setS((s) => ({ ...s, sort })),

      resetAll: () => {
        AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
        setS(() => freshState());
        setUi(() => freshUi());
      },
    };
  }, [setS, setUi, sRef]);
}

type Actions = ReturnType<typeof useActions>;
interface Store { s: AppState; ui: Ui; a: Actions }

const StoreContext = createContext<Store | null>(null);

/**
 * The stop on Today is over once its claim is sent or put off (Edward, 6 Dec: "after you send the
 * claim this page should reset"): Today goes back to watching, and the claim lives in Claims. A
 * live stop is already in the history. A prototype stop's claim only exists while the stop does
 * (demoClaimLoad), so it's written into the history first, under the same id, keeping its claim.
 */
function retireStop(s: AppState): AppState {
  const st = s.stop;
  let history = s.history;
  const demo = st.live ? null : demoClaimLoad(s);
  if (demo) {
    const l = demo.l;
    const entry: LoggedStop = {
      id: l.id,
      place: l.name,
      load: l.number ?? '',
      dayStart: demo.day,
      arrive: l.arrive,
      appt: l.appt,
      leave: l.leave,
      brk: l.brk,
      bol: st.bol,
      bolIn: st.bolTimes?.in ?? null,
      bolOut: st.bolTimes?.out ?? null,
    };
    history = upsert(history, entry);
  }
  return { ...s, history, stop: freshStop(), load: s.load?.recurring ? s.load : null };
}

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [s, setSRaw] = useState<AppState | null>(null);
  const [ui, setUiRaw] = useState<Ui>(freshUi);
  const sRef = useRef<AppState>(freshState());

  // Load once from AsyncStorage (localStorage on web).
  // Prototype: a link with ?fresh starts over from Welcome, as a new driver would (Edward, 5 Dec:
  // the preview opened wherever he'd left off). Web only; the parameter is dropped once used.
  useEffect(() => {
    const fresh = Platform.OS === 'web' && new URLSearchParams(window.location.search).has('fresh');
    if (fresh) window.history.replaceState(null, '', window.location.pathname);
    (fresh ? AsyncStorage.removeItem(STORAGE_KEY).then(() => null) : AsyncStorage.getItem(STORAGE_KEY))
      .then(parseState)
      .catch(() => freshState())
      .then((loaded) => {
        sRef.current = loaded;
        setSRaw(loaded);
      });
  }, []);

  const setS = useCallback((fn: (s: AppState) => AppState) => {
    setSRaw((prev) => {
      const next = fn(prev ?? freshState());
      sRef.current = next;
      return next;
    });
  }, []);
  const setUi = useCallback((fn: (u: Ui) => Ui) => setUiRaw(fn), []);
  const a = useActions(setS, setUi, sRef);

  // Persist on every change (best effort, like v1).
  useEffect(() => {
    if (s) AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(s)).catch(() => {});
  }, [s]);

  // While at the dock the clock ticks every second: real time for a live stop,
  // otherwise the prototype's fast clock (1 real second = 1 simulated minute).
  const atDock = s?.stop.phase === 'dock';
  const live = !!s?.stop.live;
  useEffect(() => {
    if (!atDock) return;
    const tick = () =>
      setS((x) => ({ ...x, now: x.stop.live ? stopNow(x.stop, x.now, Date.now()) : x.now + SIM_MINUTES_PER_SECOND }));
    if (live) tick(); // catch up after the app was closed
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [atDock, live, setS]);

  // When free time runs out, the island auto-expands once (Figma stage 2).
  const inDetention = s && atDock ? s.now >= stopCalc(s.stop, s.now, s.rules).freeEnd : false;
  useEffect(() => {
    if (inDetention && s && !s.islandAlerted) {
      setS((x) => ({ ...x, islandAlerted: true }));
      a.flashIsland();
    }
  }, [inDetention, s, setS, a]);

  if (!s) return null;
  return <StoreContext.Provider value={{ s, ui, a }}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const v = useContext(StoreContext);
  if (!v) throw new Error('useStore must be used inside AppStoreProvider');
  return v;
}
