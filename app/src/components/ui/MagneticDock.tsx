import React, { useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { Icon, type IconName } from './Icon';
import { BODY, colors, radius } from '../../theme/theme';
import { TourAnchor } from '../tour/TourAnchor';

/**
 * A macOS-style dock, for touch.
 *
 * Adapted from "Magnetic Dock" by Harsh Jadhav (componentry.dev, MIT) and
 * rebuilt for React Native. On a phone there is no pointer to follow, so the
 * finger does it: slide along the dock and the tile under it swells and lifts,
 * its neighbours a little less, with a label bubble above; let go to choose.
 * A plain tap chooses too. The active tile is a yellow key; the rest are bare
 * icons on the dock's flat card.
 */
export interface DockItem {
  id: string;
  label: string;
  icon: IconName;
  active?: boolean;
  badge?: number;
  /** Lets Hazel's tour point at this tile (see TourAnchor). */
  anchor?: string;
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
          // A quick tap can end before the measurement started on grant has
          // come back, which would read the finger against a dock at x = 0
          // and pick a tab to the right. Measure again and choose after it.
          const pageX = e.nativeEvent.pageX;
          rest();
          const choose = (x: number) => {
            rowX.current = x;
            live.current[nearest(pageX - x)]?.onPress();
          };
          if (row.current) row.current.measureInWindow((x) => choose(x));
          else choose(rowX.current);
        },
        onPanResponderTerminate: rest,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items.length, iconSize, gap, reach, maxScale, width],
  );

  return (
    <View ref={row} onLayout={() => row.current?.measureInWindow((x) => (rowX.current = x))} style={[styles.dock, width ? { width, padding: PAD } : { gap, padding: PAD }]} {...pan.panHandlers}>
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
            <Anchored id={item.anchor}>
              <Animated.View style={{ width: size, height: size, transform: [{ translateY: lift }] }}>
                <DockTile icon={item.icon} active={!!item.active} badge={item.badge} />
              </Animated.View>
              <Text style={[styles.label, item.active && styles.labelOn]} numberOfLines={1}>
                {item.label}
              </Text>
            </Anchored>
          </View>
        );
      })}
    </View>
  );
}

const PAD = 10;

function Anchored({ id, children }: { id?: string; children: React.ReactNode }) {
  if (!id) return <>{children}</>;
  return (
    <TourAnchor id={id} style={styles.anchor}>
      {children}
    </TourAnchor>
  );
}

/**
 * One tile, flat like the rest of the app: resting tiles are just the icon,
 * and the active one is a yellow key with a darker underside, the same raised
 * look as the game buttons.
 */
export function DockTile({ icon, active, badge }: { icon: IconName; active: boolean; badge?: number }) {
  return (
    <View style={[styles.tile, active && styles.tileOn]}>
      <View style={styles.iconBox}>
        <Icon name={icon} size={22} color={active ? colors.onAccent : colors.textMid} weight={active ? 2.2 : 1.8} />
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
  anchor: { alignItems: 'center', justifyContent: 'flex-end' },
  dock: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    alignSelf: 'center',
    borderRadius: radius.xl + 6,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  slot: { alignItems: 'center', justifyContent: 'flex-end' },
  tile: { flex: 1, borderRadius: radius.lg + 2 },
  tileOn: {
    backgroundColor: colors.accent,
    borderBottomWidth: 3,
    borderBottomColor: colors.accentEdge,
  },
  iconBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: BODY, fontSize: 10, lineHeight: 13, fontWeight: '700', color: colors.textLow, marginTop: 5 },
  labelOn: { color: colors.accent },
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
    borderColor: colors.card,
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
    backgroundColor: colors.cardTop,
    borderWidth: 1,
    borderColor: colors.lineHi,
    zIndex: 10,
  },
  tipText: { fontFamily: BODY, fontSize: 12, fontWeight: '700', color: colors.textHi },
  tipArrow: {
    position: 'absolute',
    bottom: -4,
    alignSelf: 'center',
    width: 8,
    height: 8,
    backgroundColor: colors.cardTop,
    transform: [{ rotate: '45deg' }],
  },
});
