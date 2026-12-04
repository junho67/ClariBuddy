import React, { useRef } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Text } from './Text';
import { colors, radius } from '../../theme/theme';

/** Style keys that place the button in its parent; everything else styles the face. */
const OUTER_KEYS = new Set([
  'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf', 'width', 'minWidth', 'maxWidth',
  'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical',
  'position', 'top', 'left', 'right', 'bottom', 'zIndex',
]);

function splitStyle(style?: ViewStyle): [ViewStyle, ViewStyle] {
  const outer: Record<string, unknown> = {};
  const inner: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(StyleSheet.flatten(style) ?? {})) (OUTER_KEYS.has(k) ? outer : inner)[k] = v;
  return [outer as ViewStyle, inner as ViewStyle];
}

interface PrimaryButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'solid' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
}

/**
 * The app's main button, finished like a tile in the magnetic dock (see
 * MagneticDock): a glassy shine across the top-left, a hairline rim, and a
 * springy press — it sinks under the finger and bounces back on release.
 */
export function PrimaryButton({
  label,
  onPress,
  variant = 'solid',
  disabled = false,
  loading = false,
  style,
}: PrimaryButtonProps) {
  const solid = variant === 'solid';
  const [outer, inner] = splitStyle(style);
  const press = useRef(new Animated.Value(0)).current;
  const to = (v: number) =>
    Animated.spring(press, { toValue: v, friction: v ? 6 : 4, tension: v ? 260 : 180, useNativeDriver: true }).start();

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => to(1)}
      onPressOut={() => to(0)}
      disabled={disabled || loading}
      style={outer}
    >
      <Animated.View
        style={[
          styles.base,
          solid ? styles.solid : styles.ghost,
          disabled && styles.disabled,
          inner,
          {
            transform: [
              { scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.95] }) },
              { translateY: press.interpolate({ inputRange: [0, 1], outputRange: [0, 1.5] }) },
            ],
          },
        ]}
      >
        {/* The shine: brightest at the top-left corner, gone by the middle. */}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id={solid ? 'btnShineSolid' : 'btnShineGhost'} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor="#ffffff" stopOpacity={solid ? 0.38 : 0.16} />
                <Stop offset="0.55" stopColor="#ffffff" stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100" height="100" fill={solid ? 'url(#btnShineSolid)' : 'url(#btnShineGhost)'} />
          </Svg>
        </View>
        {loading ? (
          <ActivityIndicator color={solid ? colors.onAccent : colors.textHi} />
        ) : (
          <Text style={[styles.label, !solid && styles.ghostLabel]}>{label}</Text>
        )}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    height: 52,
    borderRadius: radius.lg + 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    overflow: 'hidden',
    borderWidth: 1,
  },
  solid: {
    backgroundColor: colors.accent,
    borderColor: 'rgba(255,240,180,0.7)',
    shadowColor: colors.accent,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  ghost: { backgroundColor: colors.cardHi, borderColor: 'rgba(255,255,255,0.12)' },
  disabled: { opacity: 0.4 },
  label: { fontSize: 16, fontWeight: '700', color: colors.onAccent },
  ghostLabel: { color: colors.textHi },
});
