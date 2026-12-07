import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { router, usePathname } from 'expo-router';
import { tapActiveTab } from './tabTop';
import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useReduceMotion } from './stepMotion';
import { needsYou, settlementDue } from '../logic/claims';
import { useNow } from '../state/useNow';
import { useClaims } from '../state/useClaims';
import { color, fontFamily, type } from '../theme/tokens';
import { TAB_PILL, useTabSpace } from './Chrome';
import { TabCompaniesIcon, TabPaycheckIcon, TabTodayIcon } from './Icons';

/** The Claims count, popping in from half size and bumping when it changes, as iOS badges do. */
function NativeBadge({ count }: { count: number }) {
  const reduce = useReduceMotion();
  const [scale] = useState(() => new Animated.Value(reduce ? 1 : 0.5));
  const first = useRef(true);
  useEffect(() => {
    if (reduce) return scale.setValue(1);
    if (!first.current) scale.setValue(1.18);
    first.current = false;
    Animated.spring(scale, { toValue: 1, speed: 20, bounciness: 10, useNativeDriver: true }).start();
  }, [count, reduce, scale]);
  return (
    <Animated.View style={[styles.badge, { transform: [{ scale }] }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text style={styles.badgeText}>{count > 9 ? '9+' : count}</Text>
    </Animated.View>
  );
}

const TABS = [
  { href: '/today', label: 'Today', Icon: TabTodayIcon },
  { href: '/paycheck', label: 'Claims', Icon: TabPaycheckIcon },
  { href: '/companies', label: 'Companies', Icon: TabCompaniesIcon },
] as const;

/**
 * Floating pill tab bar in Liquid Glass. On iOS 26 it is Apple's real glass
 * (expo-glass-effect). Elsewhere it is the same pill as frosted glass: a
 * translucent white with the content blurred behind it on the web, and plain
 * translucent white where blur isn't available.
 */
export function TabBar() {
  const path = usePathname();
  const { pillBottom } = useTabSpace();
  const native = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const Shell = native ? GlassView : View;
  // What needs you on Claims: claims to send or ask about, and on settlement day, the
  // settlement to check (its reminder, now that Today doesn't carry a card for it).
  const claims = useClaims();
  const now = useNow();
  const todo = claims.filter(needsYou).length + (settlementDue(claims, now) ? 1 : 0);
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: pillBottom }]}>
      <Shell style={[styles.pill, native ? null : FROSTED]} {...(native ? { glassEffectStyle: 'regular' as const, isInteractive: true } : {})}>
        {TABS.map(({ href, label, Icon }) => {
          const on = path === href;
          return (
            <Pressable
              key={href}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={href === '/paycheck' && todo ? `${label}, ${todo} need${todo === 1 ? 's' : ''} you` : label}
              onPress={() => (on ? tapActiveTab(href) : router.navigate(href))}
              style={[styles.tab, on && styles.tabOn]}
            >
              {/* As the web bar: black, filled when selected and outlined otherwise. */}
              <View>
                <Icon on={on} c={on ? color.tabOn : color.ink} />
                {href === '/paycheck' && todo ? <NativeBadge count={todo} /> : null}
              </View>
              <Text style={[type.labelTab, { color: color.ink }]}>{label}</Text>
            </Pressable>
          );
        })}
      </Shell>
    </View>
  );
}

/** Web and Android stand-in for Liquid Glass: translucent white, the page blurred behind it. */
const FROSTED = {
  backgroundColor: color.bar,
  // Web only; native platforms ignore these keys.
  backdropFilter: 'blur(20px) saturate(180%)',
  WebkitBackdropFilter: 'blur(20px) saturate(180%)',
  boxShadow: '0 8px 24px rgba(0,0,0,0.08), 0 1px 3px rgba(0,0,0,0.06)',
} as unknown as ViewStyle;

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 20, right: 20 },
  // iOS's tab badge: a count on the icon's top right, in the app's flag red (what needs you).
  badge: { position: 'absolute', top: -5, left: 14, minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: 9, backgroundColor: color.flag, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontFamily: fontFamily.semibold, fontSize: 12, color: color.onFlag, fontVariant: ['tabular-nums'] },
  pill: {
    height: TAB_PILL,
    borderRadius: TAB_PILL / 2,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 4,
  },
  tab: {
    flex: 1,
    height: TAB_PILL - 8,
    borderRadius: (TAB_PILL - 8) / 2,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  // The selected tab sits on a slightly darker capsule, like the system tab bar.
  tabOn: { backgroundColor: 'rgba(0,0,0,0.08)' },
});
