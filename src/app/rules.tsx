import { router } from 'expo-router';
import { BackBar, PageTitle, Screen } from '../components/Chrome';
import { RuleEditor, Switch } from '../components/RuleEditor';
import { StyleSheet, View } from 'react-native';
import { Button, Card, Gap, Row, Seg, T } from '../components/ui';
import { ChevronRight } from '../components/Icons';
import { color } from '../theme/tokens';
import { formatPhone } from '../logic/account';
import { setsStopsOnce, type LoadStyle } from '../logic/state';
import { useStore } from '../state/AppStore';

/** v1 19 Your rules (from the profile button) */
export default function YourRules() {
  const { s, a } = useStore();
  const reset = () => {
    a.resetAll();
    router.replace('/welcome');
  };
  return (
    <Screen
      header={<BackBar label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/today'))} />}
    >
      <PageTitle text="Your rules">
        <T v="h2">Your rules</T>
      </PageTitle>
      <Gap h={8} />
      <T v="bodySmall">{s.company || 'Your company'}. Changes update your claims.</T>
      {/* Account (Edward, 5 Dec): the person icon opens this page, so you come first, as in iOS
            Settings. The card opens Account, where the name, the number, Sign out and Delete
            account are. The line above stays with the title it explains. */}
      <Gap h={16} />
      <Card onPress={() => router.push('/account-settings')}>
        <Row style={styles.account}>
          <View style={styles.avatar}>
            <T v="bodyStrong">{(s.name ?? '?').charAt(0).toUpperCase()}</T>
          </View>
          <View style={styles.grow}>
            <T v="bodyStrong">{s.name ?? 'Your account'}</T>
            {s.phone ? <T v="bodySmall">{formatPhone(s.phone)}</T> : null}
          </View>
          <ChevronRight />
        </Row>
      </Card>
      {/* Your stops: the record of every stop, to copy or export (Edward, 6 Dec). It was at the
          foot of Claims, but it holds stops with no claim too; it's your data, so it sits with
          your account, as data and export do in iOS settings. */}
      {s.history.length ? (
        <>
          <Gap h={12} />
          <Card onPress={() => router.push('/history')}>
            <Row style={styles.account}>
              <View style={styles.grow}>
                <T v="bodyStrong">Your stops</T>
                <T v="bodySmall">{`${s.history.length} stop${s.history.length > 1 ? 's' : ''} · copy or export`}</T>
              </View>
              <ChevronRight />
            </Row>
          </Card>
        </>
      ) : null}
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
      <Gap h={32} />
      {/* Testing only, so the quietest thing on the page. */}
      <Button label="Reset prototype" variant="text" onPress={reset} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  // As the breaks switch's row (RuleEditor ruleHead).
  switchRow: { minHeight: 28 },
  grow: { flex: 1 },
  account: { alignItems: 'center', gap: 14 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: color.slab2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
