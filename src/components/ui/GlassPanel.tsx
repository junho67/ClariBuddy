import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { colors } from '../../theme/theme';

interface GlassPanelProps {
  children?: React.ReactNode;
  radius?: number;
  /** Kept for call sites written against the old frosted panel; unused. */
  intensity?: number;
  /** Opacity of the card fill over whatever is behind it, 0-1. */
  tint?: number;
  style?: ViewStyle;
  contentStyle?: ViewStyle;
}

/**
 * A flat card. This used to be frosted glass; the design moved to flat
 * surfaces, and the name stayed so the screens that float panels over the 3D
 * instrument did not all need touching.
 */
export function GlassPanel({ children, radius = 12, tint = 0.92, style, contentStyle }: GlassPanelProps) {
  return (
    <View
      style={[
        styles.wrap,
        { borderRadius: radius, backgroundColor: `rgba(17,19,23,${Math.max(0.6, tint)})` },
        style,
      ]}
    >
      <View style={[styles.content, contentStyle]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.line,
  },
  content: { flex: 1 },
});
