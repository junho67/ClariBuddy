import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { colors, space, DISPLAY } from '../../theme/theme';

/** Round back button, centred title, optional right-hand control. */
export function ScreenHeader({ title, onBack, right }: { title: string; onBack: () => void; right?: React.ReactNode }) {
  return (
    <View style={styles.row}>
      <Pressable onPress={onBack} hitSlop={10} style={styles.btn} accessibilityLabel="Back">
        <Text style={styles.back}>‹</Text>
      </Pressable>
      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      <View style={styles.side}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space(2) },
  btn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.cardHi, alignItems: 'center', justifyContent: 'center' },
  back: { fontSize: 28, lineHeight: 30, color: colors.textHi, fontWeight: '600', marginTop: -3 },
  title: { flex: 1, textAlign: 'center', fontFamily: DISPLAY, fontSize: 20, fontWeight: '800', color: colors.textHi },
  side: { width: 40, alignItems: 'flex-end' },
});
