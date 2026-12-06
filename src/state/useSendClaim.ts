import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { claimSheetText, type Claim } from '../logic/claims';
import { useStore } from './AppStore';
import { currentClaimId } from './currentClaim';
import { markFresh } from './freshClaim';

/**
 * Send a claim from where the stop ends (Today, the stop summary): straight to the Send claim
 * sheet, whose text is what goes out and can be edited (Edward, 5 Dec: the claim sheet page in
 * between showed the same amount and times a third time). The first send lands on Claims with
 * the claim lit, as it did from the claim sheet. The sheet stays as the record, from the claim.
 */
export function useSendClaim(c: Claim | undefined) {
  const { s, a } = useStore();
  const sends = c ? c.events.filter((e) => e.k === 'sent').length : 0;
  const prev = useRef(sends);
  useEffect(() => {
    const before = prev.current;
    prev.current = sends;
    if (!c || sends <= before || before > 0) return;
    markFresh(c.id);
    if (router.canDismiss()) router.dismissAll();
    router.navigate('/paycheck');
  }, [sends, c]);
  const send = () => {
    if (!c) return;
    const hist = s.history.find((h) => h.id === c.id);
    const bol = c.id === currentClaimId(s) ? s.stop.bol : !!hist?.bol;
    a.openClaimMessage([c.id], 'sent', claimSheetText(c, s.rules, !!bol));
  };
  /** Not now: to Claims with the claim lit, so you see where it waits (as after a send). */
  const later = () => {
    if (!c) return;
    a.sendLater();
    markFresh(c.id);
    if (router.canDismiss()) router.dismissAll();
    router.navigate('/paycheck');
  };
  return { send, later };
}
