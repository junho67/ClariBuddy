import React, { useState } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { Text } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AudioStudioModule } from '@siteed/audio-studio';
import type { RootStackParamList } from '../navigation/types';
import type { KeyId } from '../data/fingerings';
import { Clarinet3D } from '../components/Clarinet3D';
import { HighlightText } from '../components/ui/HighlightText';
import { ProgressSegments } from '../components/ui/ProgressSegments';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { Mascot, MASCOT_NAME, type MascotMood } from '../components/Mascot';
import { colors, space, type } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Onboarding'>;

interface Slide {
  lines: Array<Array<{ text: string; mark?: boolean }>>;
  body: string;
  keys: KeyId[];
  /** Hazel takes the stage, or the 3D clarinet does. */
  hero: { hazel: MascotMood } | '3d';
}

const SLIDES: Slide[] = [
  {
    lines: [[{ text: `Hi! I'm ${MASCOT_NAME}` }], [{ text: 'your ' }, { text: 'clarinet buddy', mark: true }]],
    body: '',
    keys: [],
    hero: { hazel: 'wave' },
  },
  {
    lines: [[{ text: "I'll show you" }], [{ text: 'every key ' }, { text: 'in 3D', mark: true }]],
    body: '',
    keys: ['T', 'L1', 'L2', 'L3'],
    hero: '3d',
  },
  {
    lines: [[{ text: "…and I'll listen" }], [{ text: 'to ' }, { text: 'every note', mark: true }]],
    body: 'The microphone stays on this phone.',
    keys: ['T', 'L1'],
    hero: { hazel: 'play' },
  },
];

export function OnboardingScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const [micDenied, setMicDenied] = useState(false);

  const isLast = index === SLIDES.length - 1;
  const slide = SLIDES[index];

  const goNext = async () => {
    if (!isLast) {
      setIndex((prev) => prev + 1);
      return;
    }
    try {
      const result = await AudioStudioModule.requestPermissionsAsync();
      if (result?.granted) {
        navigation.replace('ClarinetSelect', { next: 'LevelCheck' });
      } else {
        setMicDenied(true);
      }
    } catch {
      setMicDenied(true);
    }
  };

  // The instrument course needs no microphone, so a refusal still leads
  // somewhere useful rather than dead-ending onboarding.
  const skipToApp = () => navigation.replace('ClarinetSelect', { next: 'LevelCheck' });

  return (
    <View style={[styles.container, { paddingTop: insets.top + space(3) }]}>
      <View style={styles.header}>
        <ProgressSegments count={SLIDES.length} index={index} />
      </View>

      {slide.hero === '3d' ? (
        <Clarinet3D
          style={styles.hero}
          framing="hero"
          activeKeys={slide.keys}
          interactive={false}
          autoRotate
        />
      ) : (
        <View style={[styles.hero, styles.hazelStage]}>
          <View style={styles.hazelSpot} />
          <Mascot key={index} size={250} mood={slide.hero.hazel} />
        </View>
      )}

      <View style={[styles.footer, { paddingBottom: insets.bottom + space(4) }]}>
        <HighlightText lines={slide.lines} style={type.hero} />
        {!!slide.body && <Text style={styles.body}>{slide.body}</Text>}

        {micDenied && (
          <Text style={styles.denied}>
            No microphone? The 3D fingerings still work.
          </Text>
        )}

        <PrimaryButton
          label={isLast ? 'Allow microphone' : 'Next'}
          onPress={() => void goNext()}
          style={styles.next}
        />
        <Pressable onPress={skipToApp} hitSlop={12} style={styles.skip}>
          <Text style={styles.skipText}>{micDenied ? 'Maybe later' : 'Skip'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: space(6) },
  hero: { flex: 1, marginTop: space(2) },
  hazelStage: { alignItems: 'center', justifyContent: 'center' },
  hazelSpot: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: colors.accentSoft,
  },
  footer: { paddingHorizontal: space(6), paddingTop: space(2) },
  body: { ...type.body, marginTop: space(4) },
  denied: {
    ...type.label,
    color: colors.accent,
    marginTop: space(3),
    lineHeight: 19,
  },
  next: { marginTop: space(7) },
  skip: { alignSelf: 'center', paddingVertical: space(3), marginTop: space(1) },
  skipText: { ...type.label, color: colors.textMid, fontSize: 14 },
});
