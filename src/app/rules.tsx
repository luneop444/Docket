import { router } from 'expo-router';
import { BackBar, Screen } from '../components/Chrome';
import { RuleEditor, Switch } from '../components/RuleEditor';
import { StyleSheet, View } from 'react-native';
import { Button, Card, Fake, Gap, Row, Seg, T } from '../components/ui';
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
      <T v="bodySmall">
        {s.company || 'your company'}. You entered these rules. Changing a rule recalculates your claims and
        today’s stop.
      </T>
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
      <Gap h={8} />
      <T v="bodyTiny">
        {setsStopsOnce(s.loadStyle)
          ? 'Docket watches your weekly stops on every run. You don’t add loads.'
          : s.loadStyle === 'mix'
            ? 'Add loads when dispatch sends them, or save one as your weekly route.'
            : s.loadStyle === 'different'
              ? 'You add each load when dispatch sends it.'
              : // Not picked yet: said so, rather than describing a choice not made.
                'Pick one. Until then, you add each load when dispatch sends it.'}
      </T>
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
      <Gap h={8} />
      <T v="bodyTiny">
        {s.location === 'always'
          ? `Docket starts the clock at stops you’ve been to and asks when you leave, while the app is open. ${
              Object.keys(s.placeCoords).length
            } place${Object.keys(s.placeCoords).length === 1 ? '' : 's'} saved on this phone.`
          : 'You tap “I’m here” and “I left”. Location stays off.'}
      </T>
      <Gap h={24} />
      <Card onPress={() => router.push('/history')}>
        <T v="bodyStrong">Your stops</T>
        <Gap h={4} />
        <T v="bodySmall">
          {s.history.length
            ? `${s.history.length} stop${s.history.length === 1 ? '' : 's'} logged. See them, copy them as text, or download a CSV.`
            : 'Stops you time with “I’m here” are kept here, ready to copy or export.'}
        </T>
      </Card>
      <Gap h={24} />
      {/* Account: who's signed in, and the way out. Signing out keeps the data on this phone. */}
      <T v="bodyStrong">Account</T>
      <Gap h={8} />
      <T v="bodySmall">
        {s.phone ? `${s.name ?? 'Signed in'} · ${formatPhone(s.phone)}` : s.name ?? 'Signed in'}
        <Fake />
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
      <Gap h={8} />
      <T v="bodyTiny">Your stops and claims stay on this phone. Sign in with the same number to pick up where you left off.</T>
      <Gap h={24} />
      <Card>
        <T v="bodyStrong">About this prototype</T>
        <Gap h={8} />
        <T v="bodySmall">
          Prototype v2 for AIxD Project 3. Real: your rules and the detention math, loads you type in, stops timed
          with your phone’s clock and location (with the app closed on the iPhone build), reminders, Claude reading your
          rate con, BOL and settlement, the claims and the messages to your fleet manager. Simulated: the
          prototype controls, sharing a rate con into the app, and company data.
        </T>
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
