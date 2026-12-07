import { router } from 'expo-router';
import { settlementDue } from '../logic/claims';
import { money } from '../logic/format';
import { useStore } from '../state/AppStore';
import { useClaims } from '../state/useClaims';
import { useNow } from '../state/useNow';
import { CameraIcon } from './Icons';
import { AmountCard } from './Slab';
import { Gap } from './ui';

/**
 * Settlement day on Today: one check, not a tab. It's the same card as Claims' total (Edward,
 * 7 Dec: "make this more my system"): what's being checked as the figure, lit because it's money
 * you earned, and Scan settlement in its foot, which opens the camera. Typing the total instead
 * is offered on the camera itself, so the card has one action, not two stacked buttons. The white
 * "Settlement day" chip and its sentence-long heading were their own pattern; the label says it.
 */
export function PaydayCard() {
  const { s } = useStore();
  const claims = useClaims();
  const now = useNow();
  // A stop in progress keeps the top of Today.
  if (s.stop.phase === 'dock' || s.stop.phase === 'arriving') return null;
  const due = settlementDue(claims, now);
  if (!due) return null;
  const n = due.claims.length;
  const owed = due.claims.reduce((t, c) => t + c.left, 0);
  const carried = due.claims.filter((c) => c.missed > 0).length;
  const loads = `${n} load${n > 1 ? 's' : ''}`;

  return (
    <>
      <Gap h={32} />
      <AmountCard
        label="Settlement day · check it’s paid"
        amount={money(owed)}
        basis={carried ? `Claimed on ${loads}, ${carried} carried over from the last settlement` : `Claimed on ${loads}`}
        action={{ label: 'Scan settlement', icon: (c) => <CameraIcon c={c} size={18} />, onPress: () => router.push('/settlement?go=scan') }}
      />
    </>
  );
}
