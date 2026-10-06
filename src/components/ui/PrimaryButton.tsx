import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, ViewStyle } from 'react-native';
import { Text } from './Text';
import { colors, radius } from '../../theme/theme';

interface PrimaryButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'solid' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
}

export function PrimaryButton({
  label,
  onPress,
  variant = 'solid',
  disabled = false,
  loading = false,
  style,
}: PrimaryButtonProps) {
  const solid = variant === 'solid';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.base,
        solid ? styles.solid : styles.ghost,
        pressed && (solid ? styles.solidPressed : styles.ghostPressed),
        disabled && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={solid ? colors.onAccent : colors.textHi} />
      ) : (
        <Text style={[styles.label, !solid && styles.ghostLabel]}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    height: 52,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  solid: { backgroundColor: colors.accent },
  solidPressed: { backgroundColor: colors.accentDeep },
  ghost: { backgroundColor: colors.cardHi },
  ghostPressed: { backgroundColor: colors.cardTop },
  disabled: { opacity: 0.4 },
  label: { fontSize: 16, fontWeight: '700', color: colors.onAccent },
  ghostLabel: { color: colors.textHi },
});
