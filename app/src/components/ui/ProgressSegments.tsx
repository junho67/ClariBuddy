import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, radius } from '../../theme/theme';

interface ProgressSegmentsProps {
  count: number;
  index: number;
}

/** Segmented pager indicator, filled up to and including the active step. */
export function ProgressSegments({ count, index }: ProgressSegmentsProps) {
  return (
    <View style={styles.row}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={[styles.seg, i <= index && styles.segOn]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  seg: {
    flex: 1,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.cardTop,
  },
  segOn: { backgroundColor: colors.accent },
});
