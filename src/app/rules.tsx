import { router } from 'expo-router';
import { BackBar, Screen } from '../components/Chrome';
import { RuleEditor, Switch } from '../components/RuleEditor';
import { StyleSheet, View } from 'react-native';
import { Button, Gap, ListCard, ListRow, Row, Seg, T } from '../components/ui';
import { SheetShell } from '../components/Overlays';
import { color } from '../theme/tokens';
import { useState } from 'react';
import { formatPhone } from '../logic/account';
import { setsStopsOnce, type LoadStyle } from '../logic/state';
import { useStore } from '../state/AppStore';

/** v1 19 Your rules (from the profile button) */
export default function YourRules() {
  const { s, a } = useStore();
  const [deleting, setDeleting] = useState(false);
  const reset = () => {
    a.resetAll();
    router.replace('/welcome');
  };
  return (
    <>
      <Screen
        header={
          <BackBar label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/today'))} />
        }
      >
        <T v="h2">Your rules</T>
        <Gap h={8} />
        <T v="bodySmall">{s.company || 'Your company'}. Changes update your claims.</T>
        <RuleEditor />
        <Gap h={24} />
        <T v="bodyStrong">How your loads come in</T>
        <Gap h={10} />
        <Seg<LoadStyle>
          label="How your loads come in"
          options={[
            { key: 'same', label: 'Same stops' },
            { key: 'different', label: 'Different' },
            { key: 'mix', label: 'Mix' },
          ]}
          value={s.loadStyle}
          onChange={a.setLoadStyle}
        />
        {setsStopsOnce(s.loadStyle) || (s.loadStyle === 'mix' && s.load?.recurring) ? (
          <>
            <Gap h={12} />
            <Button
              label={s.load ? 'Change weekly stops' : 'Set up weekly stops'}
              variant="quiet"
              small
              onPress={() => router.push('/add-load')}
            />
          </>
        ) : null}
        <Gap h={24} />
        {/* On or off, so a switch, like the breaks switch below (Edward, 4 Dec): "By hand" wasn't a
          second way of noticing stops, just location off. */}
        <Row style={styles.switchRow}>
          <View style={styles.grow}>
            <T v="bodyStrong">Use location</T>
          </View>
          <Switch
            label="Use location to notice your stops"
            on={s.location === 'always'}
            onChange={(on) => a.setLocation(on ? 'always' : 'manual')}
          />
        </Row>
        <Gap h={24} />
        {/* Account (Edward, 5 Dec, option B of three): one grouped list at the bottom, like iOS
          settings lists. Account actions go last, away from the rules, so they're found where
          people look and not hit by accident. Delete account: App Store guideline 5.1.1(v) needs it
          for any app you can sign up in. Reset is for testing only, so it's the quietest thing here. */}
        <Gap h={8} />
        <T v="bodyStrong">Account</T>
        <Gap h={10} />
        <ListCard>
          <ListRow accessibilityLabel={`${s.name ?? 'Signed in'}${s.phone ? `, ${formatPhone(s.phone)}` : ''}`}>
            <Row style={styles.between}>
              <T v="body">{s.name ?? 'Signed in'}</T>
              {s.phone ? (
                <T v="body" c={color.sub}>
                  {formatPhone(s.phone)}
                </T>
              ) : null}
            </Row>
          </ListRow>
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
        <Gap h={24} />
        <Button label="Reset prototype" variant="text" onPress={reset} />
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
  // As the breaks switch's row (RuleEditor ruleHead).
  switchRow: { minHeight: 28 },
  grow: { flex: 1 },
  between: { flex: 1, justifyContent: 'space-between', gap: 12 },
});
