import React, { useMemo, useRef } from 'react';
import { Animated, Easing, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { useNavigation, useNavigationState } from '@react-navigation/native';
import { Text } from '../components/ui/Text';
import { Icon } from '../components/ui/Icon';
import { useT } from '../i18n';
import { colors, radius, space } from '../theme/theme';
import { TAB_LABEL } from './GlassTabBar';

/**
 * Going back between tabs.
 *
 * The tab navigator keeps a history (backBehavior="history"), so "back" from
 * a tab means the tab you were on before it, like an undo. Two ways in:
 * the pill at the top of each tab (TabBack), and a swipe to the right
 * anywhere on the page (SwipeBackLayout). Only the tab history is used, never
 * the stack underneath, so a swipe can't land back on onboarding.
 */

interface TabState {
  routes: Array<{ key: string; name: string }>;
  history?: Array<{ type: string; key?: string }>;
}

/** The tab before this one in the history, if there is one. */
function previousTab(state: TabState | undefined): string | null {
  const h = state?.history?.filter((e) => e.type === 'route');
  if (!state || !h || h.length < 2) return null;
  return state.routes.find((r) => r.key === h[h.length - 2].key)?.name ?? null;
}

/** "‹ Plan": shown at the top of a tab only when there is a tab to go back to. */
export function TabBack() {
  const t = useT();
  const nav = useNavigation();
  const prev = useNavigationState((s) => previousTab(s as unknown as TabState));
  if (!prev) return null;
  const label = t(TAB_LABEL[prev] ?? prev);
  return (
    <Pressable
      onPress={() => nav.goBack()}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={t('Back to {page}', { page: label })}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
    >
      <Icon name="back" size={16} color={colors.textHi} weight={2.6} />
      <Text style={styles.text}>{label}</Text>
    </Pressable>
  );
}

/** How far a swipe must travel (or how fast) to count. */
const DISTANCE = 90;
const SPEED = 0.6;

/**
 * Wraps every tab page: drag right and the page follows the finger, let go
 * far enough and it goes back a tab. Horizontal scrollers inside the page
 * (drill trays, carousels) claim the touch first, so they still scroll.
 */
export function SwipeBackLayout({ navigation, children }: { navigation: { getState(): unknown; goBack(): void }; children: React.ReactNode }) {
  const x = useRef(new Animated.Value(0)).current;
  const navRef = useRef(navigation);
  navRef.current = navigation;

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dx > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, g) => {
          const can = !!previousTab(navRef.current.getState() as TabState);
          // With nowhere to go, the page only gives a little, so the gesture still feels answered.
          const d = Math.max(0, g.dx);
          x.setValue(can ? d * 0.55 : Math.min(28, d * 0.15));
        },
        onPanResponderRelease: (_, g) => {
          const can = !!previousTab(navRef.current.getState() as TabState);
          if (can && (g.dx > DISTANCE || g.vx > SPEED)) {
            Animated.timing(x, { toValue: 420, duration: 160, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => {
              navRef.current.goBack();
              x.setValue(0);
            });
          } else {
            Animated.spring(x, { toValue: 0, friction: 8, tension: 90, useNativeDriver: true }).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(x, { toValue: 0, friction: 8, tension: 90, useNativeDriver: true }).start();
        },
      }),
    [x]
  );

  return (
    <View style={styles.under} {...pan.panHandlers}>
      <Animated.View
        style={[
          styles.page,
          {
            transform: [{ translateX: x }],
            opacity: x.interpolate({ inputRange: [0, 420], outputRange: [1, 0.4], extrapolate: 'clamp' }),
          },
        ]}
      >
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  /** What shows behind the page as it slides away. */
  under: { flex: 1, backgroundColor: '#000' },
  page: { flex: 1 },
  pill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(1),
    height: 34,
    paddingLeft: space(2),
    paddingRight: space(3),
    borderRadius: radius.pill,
    backgroundColor: colors.cardHi,
  },
  pressed: { opacity: 0.7 },
  text: { fontSize: 14, fontWeight: '700', color: colors.textHi },
});
