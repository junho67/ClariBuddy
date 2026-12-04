import React from 'react';
import { StyleSheet, TextStyle, View } from 'react-native';
import { Text } from './Text';
import { colors } from '../../theme/theme';

interface HighlightTextProps {
  /** Lines of the headline; a segment marked `mark` gets the accent block. */
  lines: Array<Array<{ text: string; mark?: boolean }>>;
  style?: TextStyle;
}

/**
 * Editorial headline where a single word sits on a solid accent block,
 * as in the reference art direction.
 */
export function HighlightText({ lines, style }: HighlightTextProps) {
  return (
    <View>
      {lines.map((segments, i) => (
        <View key={i} style={styles.line}>
          {segments.map((seg, j) =>
            seg.mark ? (
              <View key={j} style={styles.mark}>
                <Text style={[style, styles.markText]}>{seg.text}</Text>
              </View>
            ) : (
              <Text key={j} style={style}>
                {seg.text}
              </Text>
            )
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  mark: {
    backgroundColor: colors.accent,
    paddingHorizontal: 8,
    paddingVertical: 1,
    borderRadius: 6,
  },
  markText: { color: colors.onAccent },
});
