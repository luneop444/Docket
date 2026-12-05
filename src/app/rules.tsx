import { router } from 'expo-router';
import { BackBar, Screen } from '../components/Chrome';
import { RuleEditor, Switch } from '../components/RuleEditor';
import { StyleSheet, View } from 'react-native';
import { Button, Card, Gap, Row, Seg, T } from '../components/ui';
import { formatPhone } from '../logic/account';
import { setsStopsOnce, type LoadStyle } from '../logic/state';
import { useStore } from '../state/AppStore';

/** v1 19 Your rules (from the profile button) */
export default function YourRules() {
  const { s, a } = useStore();
  return (
    <Screen
      header={
        <BackBar
          label="Back"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/today'))}
        />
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
          second way of noticing stops, just location off. The line under it says what off means. */}
      <Row style={styles.switchRow}>
        <View style={styles.grow}>
          <T v="bodyStrong">Use location</T>
        </View>
        <Switch label="Use location to notice your stops" on={s.location === 'always'} onChange={(on) => a.setLocation(on ? 'always' : 'manual')} />
      </Row>
      <Gap h={24} />
      <Card onPress={() => router.push('/history')}>
        <T v="bodyStrong">Your stops</T>
        {s.history.length ? (
          <>
            <Gap h={4} />
            <T v="bodySmall">{`${s.history.length} stop${s.history.length === 1 ? '' : 's'}`}</T>
          </>
        ) : null}
      </Card>
      <Gap h={24} />
      {/* Account: who's signed in, and the way out. Signing out keeps the data on this phone. */}
      <T v="bodyStrong">Account</T>
      <Gap h={8} />
      <T v="bodySmall">
        {s.phone ? `${s.name ?? 'Signed in'} · ${formatPhone(s.phone)}` : s.name ?? 'Signed in'}
      </T>
      <Gap h={12} />
      <Button
        label="Sign out"
        variant="white"
        onPress={() => {
          a.signOut();
          router.replace('/welcome');
        }}
      />
      <Gap h={24} />
      <Card>
        <T v="bodyStrong">Prototype</T>
        <Gap h={12} />
        <Button
          label="Reset prototype"
          variant="white"
          small
          onPress={() => {
            a.resetAll();
            router.replace('/welcome');
          }}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // As the breaks switch's row (RuleEditor ruleHead).
  switchRow: { minHeight: 28 },
  grow: { flex: 1 },
});
