import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { Text } from './Text';
import Svg, { G, Line } from 'react-native-svg';
import { colors, SERIF } from '../../theme/theme';

interface ArcGaugeProps {
  /** 0-1. */
  value: number;
  size?: number;
  label?: string;
  tint?: string;
  style?: ViewStyle;
}

const TICKS = 44;
/** The dial sweeps from lower-left round to lower-right. */
const START = 160;
const END = 380;

/**
 * Radial tick gauge.
 *
 * Drawn as individual ticks rather than a stroked arc: the ticks read as a
 * measuring instrument, which suits an app about an instrument better than a
 * plain progress ring.
 */
export function ArcGauge({ value, size = 168, label, tint = colors.brass, style }: ArcGaugeProps) {
  const r = size / 2;
  const outer = r - 4;
  const inner = r - 20;
  const filled = Math.round(Math.max(0, Math.min(1, value)) * TICKS);

  return (
    <View style={[{ width: size, height: size * 0.66 }, style]}>
      <Svg width={size} height={size * 0.72}>
        <G>
          {Array.from({ length: TICKS }).map((_, i) => {
            const t = i / (TICKS - 1);
            const a = ((START + (END - START) * t) * Math.PI) / 180;
            const on = i < filled;
            const x1 = r + Math.cos(a) * inner;
            const y1 = r + Math.sin(a) * inner;
            const x2 = r + Math.cos(a) * outer;
            const y2 = r + Math.sin(a) * outer;
            return (
              <Line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={on ? tint : 'rgba(255,255,255,0.14)'}
                strokeWidth={on ? 2.6 : 2}
                strokeLinecap="round"
              />
            );
          })}
        </G>
      </Svg>

      <View style={styles.center} pointerEvents="none">
        <Text style={styles.value}>{Math.round(value * 100)}%</Text>
        {label && <Text style={styles.label}>{label}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: { fontFamily: SERIF, fontSize: 30, fontWeight: '700', color: colors.paper },
  label: { fontSize: 11, fontWeight: '700', color: colors.paperDim, marginTop: 2 },
});
