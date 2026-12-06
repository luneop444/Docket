import { router } from 'expo-router';
import { claimSheetText, type Claim } from '../logic/claims';
import { useStore } from './AppStore';
import { currentClaimId } from './currentClaim';
import { markFresh } from './freshClaim';

/**
 * Send a claim from where the stop ends (Today, the stop summary): straight to the Send claim
 * sheet, whose text is what goes out and can be edited (Edward, 5 Dec: the claim sheet page in
 * between showed the same amount and times a third time). The first send lands on Claims with
 * the claim lit (claimMessageSent), as it did from the claim sheet. The sheet stays as the record, from the claim.
 */
export function useSendClaim(c: Claim | undefined) {
  const { s, a } = useStore();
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
