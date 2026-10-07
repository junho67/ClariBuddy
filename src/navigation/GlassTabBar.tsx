import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import type { IconName } from '../components/ui/Icon';
import { MagneticDock } from '../components/ui/MagneticDock';
import { useFrameSize } from '../hooks/useFrameSize';
import { colors } from '../theme/theme';

const TAB_ICON: Record<string, IconName> = {
  HomeTab: 'home',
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
 * The bottom bar, as a magnetic dock (see MagneticDock): Home sits in the
 * middle, the tile under your finger swells, and letting go switches tab.
 * (The file name predates both the dock and the flat bar before it.)
 */
export function GlassTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, 10);
  // Full width, less a margin each side, so the dock fits the screen.
  const { width } = useFrameSize();
  const dockW = Math.max(300, width - 2 * DOCK_MARGIN);

  // The bar keeps the dock's resting height; swollen tiles rise over the
  // screen above instead of making the bar taller and the screen jump.
  return (
    <View style={[styles.bar, { height: DOCK_REST_H + 8 + bottom }]}>
      <View style={[styles.dockHolder, { bottom }]}>
        <MagneticDock
          width={dockW}
          iconSize={50}
          items={state.routes.map((route, i) => {
            const focused = state.index === i;
            return {
              id: route.key,
              label: TAB_LABEL[route.name] ?? route.name,
              icon: TAB_ICON[route.name] ?? 'note',
              active: focused,
              onPress: () => {
                const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
              },
            };
          })}
        />
      </View>
    </View>
  );
}

/** The dock at rest: tile, dot, label and padding (see MagneticDock). */
const DOCK_REST_H = 50 + 9 + 15 + 20;
const DOCK_MARGIN = 12;

const styles = StyleSheet.create({
  bar: { backgroundColor: colors.bg, overflow: 'visible' },
  dockHolder: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
});
