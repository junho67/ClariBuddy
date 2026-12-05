import React from 'react';
import { StyleSheet, TextStyle, View } from 'react-native';
import { Text } from './Text';
import { colors } from '../../theme/theme';
import { useT } from '../../i18n';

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
  const t = useT();
  return (
    <View>
      {lines.map((segments, i) => (
        <View key={i} style={styles.line}>
          {localize(segments, t).map((seg, j) =>
            seg.mark ? (
              <View key={j} style={styles.mark}>
                <Text raw style={[style, styles.markText]}>
                  {seg.text}
                </Text>
              </View>
            ) : (
              <Text raw key={j} style={style}>
                {seg.text}
              </Text>
            )
          )}
        </View>
      ))}
    </View>
  );
}

/**
 * Word order changes between languages, so a line is translated whole
 * ("every key in 3D") and the marked words ("in 3D") are found again inside
 * the translation. If they can't be found the line shows unmarked.
 */
function localize(segments: Segment[], t: (s: string) => string): Segment[] {
  const whole = segments.map((s) => s.text).join('');
  const line = t(whole);
  if (line === whole) return segments;
  const marked = segments.find((s) => s.mark);
  if (!marked) return [{ text: line }];
  const word = t(marked.text.trim());
  const at = line.indexOf(word);
  if (at < 0) return [{ text: line }];
  return [{ text: line.slice(0, at) }, { text: word, mark: true }, { text: line.slice(at + word.length) }].filter((s) => s.text);
}

type Segment = { text: string; mark?: boolean };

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
