import React, { useState } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { Text } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { ExperienceLevel, RootStackParamList } from '../navigation/types';
import { completeOnboarding, setDailyGoal, setLevel } from '../storage/localStore';
import { accountsEnabled } from '../online/account';
import { peekSession } from '../online/client';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { ProgressSegments } from '../components/ui/ProgressSegments';
import { Icon, type IconName } from '../components/ui/Icon';
import { MascotSays } from '../components/Mascot';
import { TIER_COLOR } from '../data/catalog';
import { useT } from '../i18n';
import { colors, radius, space, DISPLAY } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'LevelCheck'>;

const LEVELS: { id: ExperienceLevel; icon: IconName; label: string; detail: string }[] = [
  { id: 'beginner', icon: 'spark', label: 'Beginner', detail: 'New, or just starting' },
  { id: 'intermediate', icon: 'note', label: 'Intermediate', detail: 'I can play up to A' },
  { id: 'pro', icon: 'trophy', label: 'Pro', detail: 'Both registers, any key' },
];

/** Daily goals, in XP. One lesson is 10 to 15 XP. */
const GOALS: { id: string; minutes: number; label: string; xp: number }[] = [
  { id: 'casual', minutes: 5, label: 'Casual', xp: 20 },
  { id: 'regular', minutes: 10, label: 'Regular', xp: 30 },
  { id: 'serious', minutes: 15, label: 'Serious', xp: 45 },
  { id: 'intense', minutes: 20, label: 'Intense', xp: 60 },
];

/**
 * Two quick questions before the path: which level you are, and how much time
 * a day you want to give it. The level picks the course and the hundred songs
 * that are open; the time sets the daily XP goal.
 *
 * Opened again from Settings (`next: 'back'`) it asks only the first.
 */
export function LevelCheckScreen({ route, navigation }: Props) {
  const insets = useSafeAreaInsets();
  const t = useT();
  const retake = route.params?.next === 'back';
  const [step, setStep] = useState<0 | 1>(0);
  const [level, setLevelId] = useState<ExperienceLevel | null>(null);
  const [goal, setGoal] = useState<string>('regular');
  const [saving, setSaving] = useState(false);

  const finish = async () => {
    const g = GOALS.find((o) => o.id === goal);
    if (!level || !g) return;
    setSaving(true);
    if (retake) {
      await setLevel(level);
      navigation.goBack();
      return;
    }
    await setDailyGoal(g.xp);
    await completeOnboarding(level);
    // Last step of setup: offer an account, unless there already is one or accounts are off.
    const session = peekSession();
    if (accountsEnabled && session?.kind !== 'account') navigation.replace('Account', { mode: 'signup', onboarding: true });
    else navigation.replace('Home', { level });
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + space(4) }]}>
      <View style={styles.header}>
        {(step === 1 || retake) && (
          <Pressable onPress={() => (step === 1 ? setStep(0) : navigation.goBack())} hitSlop={12} style={styles.back} accessibilityRole="button" accessibilityLabel={t('Back')}>
            <Icon name="back" size={20} color={colors.textHi} weight={2.4} />
          </Pressable>
        )}
        {!retake && (
          <View style={{ flex: 1 }}>
            <ProgressSegments count={2} index={step} />
          </View>
        )}
      </View>

      <MascotSays size={100} mood={step === 0 ? 'think' : 'cheer'} message={step === 0 ? t('What level are you?') : t('How long each day?')} style={styles.ask} />

      {step === 0 ? (
        <View style={styles.list}>
          {LEVELS.map((c) => {
            const on = level === c.id;
            return (
              <Pressable key={c.id} onPress={() => setLevelId(c.id)} accessibilityRole="radio" accessibilityState={{ checked: on }}>
                {({ pressed }) => (
                  <View style={[styles.card, on && styles.cardOn, pressed && styles.cardPressed]}>
                    <View style={[styles.disc, { backgroundColor: TIER_COLOR[c.id] }]}>
                      <Icon name={c.icon} size={24} color={colors.onAccent} weight={2.1} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[styles.cardLabel, on && styles.cardLabelOn]}>{t(c.label)}</Text>
                      <Text style={styles.cardDetail}>{t(c.detail)}</Text>
                    </View>
                    {on && <Icon name="check" size={22} color={colors.accent} weight={3} />}
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View style={styles.goals}>
          {GOALS.map((g) => {
            const on = goal === g.id;
            return (
              <Pressable key={g.id} style={styles.goalSlot} onPress={() => setGoal(g.id)} accessibilityRole="radio" accessibilityState={{ checked: on }}>
                {({ pressed }) => (
                  <View style={[styles.goal, on && styles.cardOn, pressed && styles.cardPressed]}>
                    <Text style={[styles.goalN, on && styles.cardLabelOn]}>{g.minutes}</Text>
                    <Text style={styles.goalUnit}>{t('min a day')}</Text>
                    <Text style={[styles.goalName, on && styles.cardLabelOn]}>{t(g.label)}</Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      )}

      <View style={[styles.footer, { paddingBottom: insets.bottom + space(4) }]}>
        <PrimaryButton
          label={retake ? t('Use this level') : step === 0 ? t('Continue') : t("I'm in!")}
          onPress={() => (step === 0 && !retake ? setStep(1) : void finish())}
          disabled={step === 0 ? !level : !goal}
          loading={saving}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: space(5) },
  header: { flexDirection: 'row', alignItems: 'center', gap: space(3), minHeight: 44 },
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.cardHi, alignItems: 'center', justifyContent: 'center' },

  ask: { marginTop: space(5) },

  list: { marginTop: space(6), gap: space(3) },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(4),
    paddingVertical: space(4),
    paddingHorizontal: space(4),
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.cardTop,
    borderBottomWidth: 5,
    backgroundColor: colors.bg,
  },
  cardOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  cardPressed: { borderBottomWidth: 2, marginTop: 3 },
  disc: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  cardLabel: { fontFamily: DISPLAY, fontSize: 20, fontWeight: '800', color: colors.textHi },
  cardLabelOn: { color: colors.accent },
  cardDetail: { fontSize: 14, fontWeight: '600', color: colors.textMid },

  goals: { marginTop: space(6), flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -space(1.5), rowGap: space(3) },
  goalSlot: { width: '50%', paddingHorizontal: space(1.5) },
  goal: { alignItems: 'center', paddingVertical: space(5), borderRadius: radius.xl, borderWidth: 2, borderBottomWidth: 5, borderColor: colors.cardTop, gap: 2 },
  goalN: { fontFamily: DISPLAY, fontSize: 40, lineHeight: 44, fontWeight: '800', color: colors.textHi },
  goalUnit: { fontSize: 13, fontWeight: '700', color: colors.textMid },
  goalName: { fontSize: 15, fontWeight: '800', color: colors.textHi, marginTop: space(2) },

  footer: { marginTop: 'auto' },
});
