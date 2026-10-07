import React, { useRef, useState } from 'react';
import { View, StyleSheet, Pressable, Animated, Easing } from 'react-native';
import { Text } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { INSTRUMENTS } from '../data/instruments';
import { setInstrument } from '../storage/localStore';
import { Clarinet3D } from '../components/Clarinet3D';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { MascotSays } from '../components/Mascot';
import { colors, radius, shadow, space, type } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'ClarinetSelect'>;

export function ClarinetSelectScreen({ route, navigation }: Props) {
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const fade = useRef(new Animated.Value(1)).current;

  const instrument = INSTRUMENTS[index];

  /** Cross-fades the caption so paging feels like the model swapped. */
  const step = (delta: number) => {
    const next = (index + delta + INSTRUMENTS.length) % INSTRUMENTS.length;
    Animated.sequence([
      Animated.timing(fade, { toValue: 0, duration: 130, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(fade, { toValue: 1, duration: 220, delay: 40, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]).start();
    setTimeout(() => setIndex(next), 130);
  };

  const confirm = async () => {
    setSaving(true);
    await setInstrument(instrument.id);
    if (route.params.next === 'back') return navigation.goBack();
    navigation.replace(route.params.next === 'Home' ? 'Home' : 'LevelCheck', {
      level: 'beginner',
    } as never);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + space(4) }]}>
      <MascotSays
        size={84}
        mood="point"
        message="Your clarinet? (Usually B♭)"
      />

      <View style={styles.stage}>
        <Clarinet3D
          style={styles.gl}
          framing="full"
          activeKeys={[]}
          modelScale={instrument.scale}
          autoRotate
          interactive={false}
        />

        <Pressable
          onPress={() => step(-1)}
          hitSlop={16}
          style={({ pressed }) => [styles.arrow, styles.arrowLeft, pressed && styles.arrowPressed]}
        >
          <Text style={styles.arrowIcon}>‹</Text>
        </Pressable>
        <Pressable
          onPress={() => step(1)}
          hitSlop={16}
          style={({ pressed }) => [styles.arrow, styles.arrowRight, pressed && styles.arrowPressed]}
        >
          <Text style={styles.arrowIcon}>›</Text>
        </Pressable>
      </View>

      <Animated.View style={[styles.caption, { opacity: fade }]}>
        <Text style={styles.name}>{instrument.name}</Text>
        <Text style={styles.detail}>{instrument.detail}</Text>
        {instrument.common && (
          <View style={styles.tag}>
            <Text style={styles.tagText}>Most popular</Text>
          </View>
        )}
      </Animated.View>

      <View style={styles.dots}>
        {INSTRUMENTS.map((item, i) => (
          <View key={item.id} style={[styles.dot, i === index && styles.dotOn]} />
        ))}
      </View>

      <View style={[styles.footer, { paddingBottom: insets.bottom + space(4) }]}>
        <PrimaryButton label="Start with this one" onPress={() => void confirm()} loading={saving} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: space(6) },
  title: { ...type.title, fontSize: 24, textAlign: 'center' },
  subtitle: { ...type.label, fontWeight: '500', textAlign: 'center', marginTop: space(2) },

  stage: { flex: 1, marginTop: space(4), justifyContent: 'center' },
  gl: { flex: 1 },
  arrow: {
    position: 'absolute',
    top: '46%',
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.lineHi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowLeft: { left: 0 },
  arrowRight: { right: 0 },
  arrowPressed: { opacity: 0.7, borderColor: colors.accent },
  arrowIcon: { color: colors.textHi, fontSize: 26, lineHeight: 28, fontWeight: '600', marginTop: -2 },

  caption: { alignItems: 'center', marginTop: space(2) },
  name: { ...type.section, fontSize: 22 },
  detail: { ...type.label, fontWeight: '500', marginTop: space(2), textAlign: 'center' },
  tag: {
    marginTop: space(3),
    paddingHorizontal: space(3),
    paddingVertical: space(1.5),
    borderRadius: radius.pill,
    backgroundColor: colors.accentSoft,
  },
  tagText: { ...type.micro, color: colors.accent, letterSpacing: 0.4 },

  dots: { flexDirection: 'row', justifyContent: 'center', gap: space(2), marginTop: space(5) },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.lineHi },
  dotOn: { backgroundColor: colors.accent, width: 22 },

  footer: { marginTop: space(6) },
});
