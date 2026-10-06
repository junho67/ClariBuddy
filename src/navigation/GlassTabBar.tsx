import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Icon, type IconName } from '../components/ui/Icon';
import { colors } from '../theme/theme';

const TAB_ICON: Record<string, IconName> = {
  HomeTab: 'clarinet',
  Plan: 'calendar',
  Bank: 'target',
  Library: 'note',
  Analytics: 'chart',
};

const TAB_LABEL: Record<string, string> = {
  HomeTab: 'Home',
  Plan: 'Plan',
  Bank: 'Drills',
  Library: 'Songs',
  Analytics: 'Stats',
};

/**
 * The bottom bar: docked, flat, five even slots. The study screens are peers,
 * so no slot is raised above the others. (The file name predates the move
 * away from the frosted floating bar.)
 */
export function GlassTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {state.routes.map((route, i) => {
        const focused = state.index === i;
        const tint = focused ? colors.textHi : colors.textLow;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="button"
            accessibilityLabel={TAB_LABEL[route.name]}
            accessibilityState={focused ? { selected: true } : {}}
            onPress={() => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
            }}
            style={styles.slot}
          >
            <Icon name={TAB_ICON[route.name] ?? 'note'} size={22} color={tint} weight={focused ? 2 : 1.6} />
            <Text style={[styles.label, { color: tint }]} numberOfLines={1}>
              {TAB_LABEL[route.name]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.bg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.lineHi,
    paddingTop: 8,
  },
  slot: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: 2 },
  label: { fontSize: 11, lineHeight: 14, fontWeight: '600', textAlign: 'center' },
});
