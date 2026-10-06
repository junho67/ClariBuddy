import React, { useState } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { Text } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { ExperienceLevel, RootStackParamList } from '../navigation/types';
import { completeOnboarding, setDailyGoal } from '../storage/localStore';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { ProgressSegments } from '../components/ui/ProgressSegments';
import { MascotSays } from '../components/Mascot';
import { colors, radius, space } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'LevelCheck'>;

interface Choice {
  id: string;
  emoji: string;
  label: string;
  detail: string;
}

const LEVELS: (Choice & { level: ExperienceLevel })[] = [
  { id: 'new', emoji: '🐣', label: 'Brand new', detail: "I've never played", level: 'beginner' },
  { id: 'some', emoji: '🎶', label: 'Tried it a little', detail: 'I can make a sound', level: 'beginner' },
  { id: 'used', emoji: '🎷', label: 'I know the basics', detail: 'I know some fingerings', level: 'experienced' },
];

/** Daily goals, in XP. One lesson is 10–15 XP. */
const GOALS: (Choice & { xp: number })[] = [
  { id: 'casual', emoji: '🌱', label: 'Casual', detail: '5 min a day', xp: 20 },
  { id: 'regular', emoji: '🙂', label: 'Regular', detail: '10 min a day', xp: 30 },
  { id: 'serious', emoji: '💪', label: 'Serious', detail: '15 min a day', xp: 45 },
  { id: 'intense', emoji: '🔥', label: 'Intense', detail: '20 min a day', xp: 60 },
];

/**
 * Two quick questions before the path: how much you've played, and how much
 * time a day you want to give it. The second sets the daily XP goal.
 */
export function LevelCheckScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<0 | 1>(0);
  const [level, setLevel] = useState<string | null>(null);
  const [goal, setGoal] = useState<string>('regular');
  const [saving, setSaving] = useState(false);

  const finish = async () => {
    const lv = LEVELS.find((o) => o.id === level);
    const g = GOALS.find((o) => o.id === goal);
    if (!lv || !g) return;
    setSaving(true);
    await setDailyGoal(g.xp);
    await completeOnboarding(lv.level);
    navigation.replace('Home', { level: lv.level });
  };

  const choices = step === 0 ? LEVELS : GOALS;
  const picked = step === 0 ? level : goal;
  const pick = step === 0 ? setLevel : setGoal;

  return (
    <View style={[styles.container, { paddingTop: insets.top + space(4) }]}>
      <View style={styles.header}>
        {step === 1 && (
          <Pressable onPress={() => setStep(0)} hitSlop={12} style={styles.back}>
            <Text style={styles.backText}>‹</Text>
          </Pressable>
        )}
        <View style={{ flex: 1 }}>
          <ProgressSegments count={2} index={step} />
        </View>
      </View>

      <MascotSays
        size={100}
        mood={step === 0 ? 'think' : 'cheer'}
        message={step === 0 ? 'Played before?' : 'Daily goal?'}
        style={styles.ask}
      />

      <View style={styles.list}>
        {choices.map((c) => {
          const on = picked === c.id;
          return (
            <Pressable key={c.id} onPress={() => pick(c.id)}>
              {({ pressed }) => (
                <View style={[styles.card, on && styles.cardOn, pressed && styles.cardPressed]}>
                  <Text style={styles.emoji}>{c.emoji}</Text>
                  <Text style={[styles.cardLabel, on && styles.cardLabelOn]}>{c.label}</Text>
                  <Text style={styles.cardDetail}>{c.detail}</Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.footer, { paddingBottom: insets.bottom + space(4) }]}>
        <PrimaryButton
          label={step === 0 ? 'Continue' : "I'm committed!"}
          onPress={() => (step === 0 ? setStep(1) : void finish())}
          disabled={!picked}
          loading={saving}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: space(5) },
  header: { flexDirection: 'row', alignItems: 'center', gap: space(3), height: 32 },
  back: { width: 28, alignItems: 'center' },
  backText: { fontSize: 30, lineHeight: 32, color: colors.textMid, fontWeight: '600' },

  ask: { marginTop: space(6) },

  list: { marginTop: space(6), gap: space(3) },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    paddingVertical: space(4),
    paddingHorizontal: space(4),
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.cardHi,
    borderBottomWidth: 4,
    backgroundColor: colors.bg,
  },
  cardOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  cardPressed: { borderBottomWidth: 2, marginTop: 2 },
  emoji: { fontSize: 26 },
  cardLabel: { flex: 1, fontSize: 17, fontWeight: '700', color: colors.textHi },
  cardLabelOn: { color: colors.accent },
  cardDetail: { fontSize: 13, fontWeight: '600', color: colors.textLow },

  footer: { marginTop: 'auto' },
});
