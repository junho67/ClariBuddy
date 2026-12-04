import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { colors } from '../../theme/theme';
import { Icon, type IconName } from './Icon';

export type MedallionState = 'locked' | 'progress' | 'done' | 'current';

interface MedallionProps {
  icon: IconName;
  state?: MedallionState;
  size?: number;
  /** Ring colour; defaults to the state's own colour. */
  tint?: string;
  style?: ViewStyle;
}

const STATE_TINT: Record<MedallionState, string> = {
  locked: colors.tier.locked,
  progress: colors.tier.progress,
  done: colors.success,
  current: colors.accent,
};

/** A flat round badge: icon on a dark disc, ringed in the state colour. */
export function Medallion({ icon, state = 'progress', size = 52, tint, style }: MedallionProps) {
  const ring = tint ?? STATE_TINT[state];
  const dim = state === 'locked';

  return (
    <View
      style={[
        styles.disc,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderColor: ring,
          borderWidth: Math.max(2, size * 0.05),
        },
        style,
      ]}
    >
      <Icon name={icon} size={size * 0.44} color={dim ? colors.textLow : colors.textHi} weight={1.8} />

      {(state === 'done' || state === 'locked') && (
        <View
          style={[
            styles.badge,
            {
              backgroundColor: state === 'done' ? colors.success : colors.cardTop,
              width: size * 0.36,
              height: size * 0.36,
              borderRadius: size * 0.18,
            },
          ]}
        >
          <Icon
            name={state === 'done' ? 'check' : 'lock'}
            size={size * 0.2}
            color={state === 'done' ? colors.onAccent : colors.textMid}
            weight={2.4}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  disc: {
    backgroundColor: colors.cardHi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    right: -3,
    top: -3,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.bg,
  },
});
