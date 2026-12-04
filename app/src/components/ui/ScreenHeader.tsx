import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { Icon } from './Icon';
import { colors, space, DISPLAY } from '../../theme/theme';

/** Round back button, centred title, optional right-hand control. */
export function ScreenHeader({ title, onBack, right }: { title: string; onBack?: () => void; right?: React.ReactNode }) {
  return (
    <View style={styles.row}>
      {onBack?<Pressable accessibilityRole="button" onPress={onBack} hitSlop={10} style={styles.btn} accessibilityLabel="Back">
        <Icon name="back" size={20} color={colors.textHi} weight={2.4} />
      </Pressable>:<View style={styles.side}/>}
      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      <View style={styles.side}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space(2) },
  btn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.cardHi, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', fontFamily: DISPLAY, fontSize: 20, fontWeight: '800', color: colors.textHi },
  side: { minWidth: 44, alignItems: 'flex-end' },
});
