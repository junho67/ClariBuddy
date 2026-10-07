import React, { useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Text } from './Text';
import { Icon, type IconName } from './Icon';
import { colors, radius } from '../../theme/theme';

/**
 * A macOS-style dock, for touch.
 *
 * Adapted from "Magnetic Dock" by Harsh Jadhav (componentry.dev, MIT) and
 * rebuilt for React Native. On a phone there is no pointer to follow, so the
 * finger does it: slide along the dock and the tile under it swells and lifts,
 * its neighbours a little less, with a label bubble above; let go to choose.
 * A plain tap chooses too. Tiles are glassy rounded squares with a shine, and
 * the active one carries a dot underneath.
 */
export interface DockItem {
  id: string;
  label: string;
  icon: IconName;
  active?: boolean;
  badge?: number;
  onPress: () => void;
}

const SPRING = { friction: 7, tension: 160, useNativeDriver: false } as const;

export function MagneticDock({
  items,
  iconSize = 46,
  maxScale = 1.42,
  reach = 110,
  gap = 10,
  width,
}: {
  items: DockItem[];
  iconSize?: number;
  maxScale?: number;
  /** How far from the finger, in points, a tile still swells. */
  reach?: number;
  gap?: number;
  /**
   * Stretch the dock to this width, each tile in an equal slot. Tiles then
   * swell within their slot rather than pushing the others along, so a
   * full-width dock never runs off the screen.
   */
  width?: number;
}) {
  const row = useRef<View>(null);
  const rowX = useRef(0);
  const scales = useRef(items.map(() => new Animated.Value(1))).current;
  const [pointing, setPointing] = useState<number | null>(null);

  // Tile centres at rest, from the dock's left edge. Measured against the
  // resting layout, not the swollen one, so the effect can't chase itself.
  const slotW = width ? (width - 2 * PAD) / items.length : 0;
  const centre = (i: number) => (width ? PAD + i * slotW + slotW / 2 : PAD + i * (iconSize + gap) + iconSize / 2);
  const nearest = (x: number) => {
    let best = 0;
    for (let i = 1; i < items.length; i++) if (Math.abs(x - centre(i)) < Math.abs(x - centre(best))) best = i;
    return best;
  };

  const follow = (pageX: number) => {
    const x = pageX - rowX.current;
    items.forEach((_, i) => {
      const d = Math.abs(x - centre(i));
      const target = 1 + (maxScale - 1) * Math.max(0, 1 - d / reach);
      Animated.spring(scales[i], { toValue: target, ...SPRING }).start();
    });
    setPointing(nearest(x));
  };

  const rest = () => {
    scales.forEach((s) => Animated.spring(s, { toValue: 1, ...SPRING }).start());
    setPointing(null);
  };

  const live = useRef(items);
  live.current = items;
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (e) => {
          // Measured on each touch: the dock moves with rotation and insets.
          row.current?.measureInWindow((x) => {
            rowX.current = x;
            follow(e.nativeEvent.pageX);
          });
        },
        onPanResponderMove: (e) => follow(e.nativeEvent.pageX),
        onPanResponderRelease: (e) => {
          const chosen = live.current[nearest(e.nativeEvent.pageX - rowX.current)];
          rest();
          chosen?.onPress();
        },
        onPanResponderTerminate: rest,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items.length, iconSize, gap, reach, maxScale, width],
  );

  return (
    <View ref={row} style={[styles.dock, width ? { width, padding: PAD } : { gap, padding: PAD }]} {...pan.panHandlers}>
      {items.map((item, i) => {
        const s = scales[i];
        const size = Animated.multiply(s, iconSize);
        const lift = s.interpolate({ inputRange: [1, maxScale], outputRange: [0, -10] });
        return (
          <View
            key={item.id}
            style={[styles.slot, width ? { width: slotW } : null]}
            accessibilityRole="button"
            accessibilityLabel={item.label}
            accessibilityState={item.active ? { selected: true } : {}}
          >
            {pointing === i && (
              <View style={styles.tip} pointerEvents="none">
                <Text style={styles.tipText}>{item.label}</Text>
                <View style={styles.tipArrow} />
              </View>
            )}
            <Animated.View style={{ width: size, height: size, transform: [{ translateY: lift }] }}>
              <DockTile icon={item.icon} active={!!item.active} badge={item.badge} />
            </Animated.View>
            <View style={[styles.dot, { opacity: item.active ? 1 : 0 }]} />
            <Text style={[styles.label, item.active && styles.labelOn]} numberOfLines={1}>
              {item.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const PAD = 10;

/** One glassy tile: a lit-from-above gradient, a hairline rim, a diagonal shine. */
export function DockTile({ icon, active, badge }: { icon: IconName; active: boolean; badge?: number }) {
  return (
    <View style={[styles.tile, active && styles.tileOn]}>
      <Svg style={StyleSheet.absoluteFill} viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={active ? 'tileFillOn' : 'tileFill'} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={active ? '#3a3524' : '#2b2e35'} />
            <Stop offset="1" stopColor={active ? '#1d1a10' : '#141619'} />
          </LinearGradient>
          <LinearGradient id="tileShine" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#ffffff" stopOpacity={0.22} />
            <Stop offset="0.5" stopColor="#ffffff" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill={active ? 'url(#tileFillOn)' : 'url(#tileFill)'} />
        <Rect x="0" y="0" width="100" height="100" fill="url(#tileShine)" />
      </Svg>
      <View style={styles.iconBox}>
        <Icon name={icon} size={24} color={active ? colors.accent : colors.textHi} weight={active ? 2.1 : 1.8} />
      </View>
      {!!badge && badge > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge > 99 ? '99+' : badge}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  dock: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    alignSelf: 'center',
    borderRadius: 26,
    backgroundColor: 'rgba(20,22,26,0.92)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
  },
  slot: { alignItems: 'center', justifyContent: 'flex-end' },
  tile: {
    flex: 1,
    borderRadius: radius.lg + 2,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  tileOn: { borderColor: 'rgba(255,210,63,0.45)' },
  iconBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: colors.accent, marginTop: 4 },
  label: { fontSize: 10, lineHeight: 13, fontWeight: '700', color: colors.textLow, marginTop: 2 },
  labelOn: { color: colors.textHi },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: colors.danger,
    borderWidth: 2,
    borderColor: '#14161a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 10, fontWeight: '800', color: '#fff' },
  tip: {
    position: 'absolute',
    bottom: '100%',
    marginBottom: 22,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: 'rgba(24,26,31,0.97)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.14)',
    zIndex: 10,
  },
  tipText: { fontSize: 12, fontWeight: '700', color: colors.textHi },
  tipArrow: {
    position: 'absolute',
    bottom: -4,
    alignSelf: 'center',
    width: 8,
    height: 8,
    backgroundColor: 'rgba(24,26,31,0.97)',
    transform: [{ rotate: '45deg' }],
  },
});
