import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { BackBar, PageTitle, Screen } from '../components/Chrome';
import { ChevronRight } from '../components/Icons';
import { SheetShell } from '../components/Overlays';
import { Field } from '../components/StopsEditor';
import { Tappable } from '../components/Tappable';
import { Button, Gap, ListCard, ListRow, T } from '../components/ui';
import { formatPhone } from '../logic/account';
import { useStore } from '../state/AppStore';
import { color, flat, radius, type } from '../theme/tokens';

/**
 * Account, from the card at the top of Your rules (Edward, 5 Dec): the card opens what it shows.
 * The name saves as it's typed; a new number goes through the texted code first, since it's how
 * you sign in. Sign out and Delete account sit last, as in iOS settings lists. Delete account is
 * needed by App Store guideline 5.1.1(v) for any app you can sign up in.
 */
export default function AccountSettings() {
  const { s, a } = useStore();
  const [name, setName] = useState(s.name ?? '');
  const [deleting, setDeleting] = useState(false);
  // An empty name isn't saved: setup needs one, and clearing the field to retype shouldn't undo it.
  useEffect(() => {
    if (name.trim() && name.trim() !== s.name) a.setName(name);
  }, [name, s.name, a]);
  const reset = () => {
    a.resetAll();
    router.replace('/welcome');
  };
  return (
    <>
      <Screen header={<BackBar fallback="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/rules'))} />}>
        <PageTitle text="Account">
          <T v="h2">Account</T>
        </PageTitle>
        <Gap h={24} />
        <Field label="First name" value={name} onChangeText={setName} placeholder="First name" name />
        <Gap h={16} />
        <T v="bodySmall">Phone number</T>
        <Gap h={6} />
        <Tappable
          accessibilityRole="button"
          accessibilityLabel={`Phone number, ${s.phone ? formatPhone(s.phone) : 'none'}. Change`}
          onPress={() => router.push({ pathname: '/sign-in', params: { mode: 'change' } })}
          give={1}
          style={styles.phone}
        >
          <T v="body" style={styles.number}>{s.phone ? formatPhone(s.phone) : 'Add a number'}</T>
          <ChevronRight />
        </Tappable>
        <Gap h={32} />
        <ListCard>
          <ListRow
            onPress={() => {
              a.signOut();
              router.replace('/welcome');
            }}
          >
            <T v="body">Sign out</T>
          </ListRow>
          <ListRow onPress={() => setDeleting(true)}>
            <T v="body" c={color.flag}>
              Delete account
            </T>
          </ListRow>
        </ListCard>
      </Screen>
      {deleting ? (
        <SheetShell title="Delete account" onClose={() => setDeleting(false)}>
          <T v="h2">Delete your account?</T>
          <Gap h={8} />
          <T v="body" c={color.sub}>
            Your stops, claims and rules are erased.
          </T>
          <Gap h={24} />
          <Button label="Delete" variant="quiet" labelColor={color.flag} onPress={reset} />
        </SheetShell>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  // The name field's shape (StopsEditor input), so the two read as a pair.
  phone: {
    ...flat,
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    paddingHorizontal: 14,
    borderRadius: radius.chip,
    borderCurve: 'continuous',
  },
  number: { flex: 1, fontVariant: ['tabular-nums'], ...type.body },
});
