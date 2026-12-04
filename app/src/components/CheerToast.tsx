import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './ui/Text';
import { usePresence, type Cheer } from '../online/presence';
import { colors, radius, space } from '../theme/theme';

/** Cheers from the practice room, floating up over whatever screen you're on. */
export function CheerToast() {
  const { cheers } = usePresence();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.host, { top: insets.top + space(14) }]} pointerEvents="none">
      {cheers.map((c) => (
        <Bubble key={c.key} cheer={c} />
      ))}
    </View>
  );
}

function Bubble({ cheer }: { cheer: Cheer }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.sequence([
      Animated.spring(t, { toValue: 1, friction: 5, useNativeDriver: true }),
      Animated.delay(2200),
      Animated.timing(t, { toValue: 2, duration: 500, useNativeDriver: true }),
    ]).start();
  }, [t]);
  return (
    <Animated.View
      style={[
        styles.bubble,
        {
          opacity: t.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] }),
          transform: [
            { translateY: t.interpolate({ inputRange: [0, 1, 2], outputRange: [20, 0, -30] }) },
            { scale: t.interpolate({ inputRange: [0, 1, 2], outputRange: [0.6, 1, 1] }) },
          ],
        },
      ]}
    >
      <Text style={styles.emoji}>{cheer.emoji}</Text>
      <Text style={styles.text} numberOfLines={1}>
        {cheer.fromName}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: space(2) },
  bubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2),
    paddingHorizontal: space(4),
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    borderWidth: 2,
    borderColor: colors.accent,
  },
  emoji: { fontSize: 22 },
  text: { fontSize: 14, fontWeight: '800', color: colors.textHi, maxWidth: 200 },
});
