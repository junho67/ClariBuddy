import React, { useState } from 'react';
import { ScrollView, StyleSheet, View, Pressable } from 'react-native';
import { Text } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { useLocalState } from '../storage/useLocalState';
import { setPlan } from '../storage/localStore';
import { buildPlan, todayISO, type PlanSpec } from '../data/plan';
import { Icon } from '../components/ui/Icon';
import { SectionHead } from '../components/ui/study';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { MascotSays } from '../components/Mascot';
import { colors, radius, space, type, SERIF } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'PlanSetup'>;

const WEEKS = [4, 6, 8, 12];
const MINUTES = [10, 20, 30, 45];
const DAYS = [3, 4, 5, 6, 7];

/**
 * Three questions, then a plan.
 *
 * The preview underneath updates as the choices change, because the honest
 * answer to "is 10 minutes a day for 12 weeks enough?" is a number of sessions, and showing
 * it before the learner commits is cheaper than letting them find out in week
 * three.
 */
export function PlanSetupScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { state } = useLocalState();

  const [weeks, setWeeks] = useState(state.plan?.weeks ?? 8);
  const [minutesPerDay, setMinutes] = useState(state.plan?.minutesPerDay ?? 20);
  const [daysPerWeek, setDays] = useState(state.plan?.daysPerWeek ?? 5);

  const spec: PlanSpec = {
    startISO: state.plan?.startISO ?? todayISO(),
    weeks,
    minutesPerDay,
    daysPerWeek,
  };
  const preview = buildPlan(spec);
  const sessions = preview.filter((d) => d.items.length > 0).length;
  const items = preview.reduce((n, d) => n + d.items.length, 0);

  const save = async () => {
    await setPlan({ ...spec, startISO: todayISO() });
    navigation.goBack();
  };

  const Row = ({
    title,
    options,
    value,
    onChange,
    suffix,
  }: {
    title: string;
    options: number[];
    value: number;
    onChange: (n: number) => void;
    suffix: string;
  }) => (
    <View style={styles.block}>
      <SectionHead title={title} />
      <View style={styles.options}>
        {options.map((n) => (
          <Pressable
            key={n}
            onPress={() => onChange(n)}
            style={[styles.option, value === n && styles.optionOn]}
          >
            <Text style={[styles.optionText, value === n && styles.optionTextOn]}>
              {n}
              {suffix}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + space(2), paddingBottom: insets.bottom + space(10) },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader title="Your plan" onBack={() => navigation.goBack()} />

      <MascotSays
        size={80}
        mood="think"
        message="How much time? ⏰"
      />

      <Row
        title="Weeks"
        options={WEEKS}
        value={weeks}
        onChange={setWeeks}
        suffix=""
      />
      <Row
        title="Min / day"
        options={MINUTES}
        value={minutesPerDay}
        onChange={setMinutes}
        suffix="′"
      />
      <Row
        title="Days a week"
        options={DAYS}
        value={daysPerWeek}
        onChange={setDays}
        suffix=""
      />

      <View style={styles.preview}>
        <Text style={styles.previewBody}>
          {sessions} sessions {items < 60 ? '⚠️ tight' : '✅'}
        </Text>
      </View>

      <Pressable style={styles.cta} onPress={save}>
        <Text style={styles.ctaText}>{state.plan ? 'Save' : 'Start'}</Text>
      </Pressable>

      {state.plan && (
        <Pressable
          onPress={async () => {
            await setPlan(null);
            navigation.goBack();
          }}
        >
          <Text style={styles.destroy}>Delete plan</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.warmBg },
  content: { paddingHorizontal: space(5), gap: space(5) },



  block: { gap: space(2) },
  options: { flexDirection: 'row', gap: space(2) },
  option: {
    flex: 1,
    height: 44,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.hair,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionOn: { backgroundColor: colors.paper, borderColor: colors.paper },
  optionText: { fontSize: 14, fontWeight: '700', color: colors.paperDim },
  optionTextOn: { color: '#111111' },

  preview: {
    padding: space(4),
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.hair,
    gap: space(1.5),
  },
  previewBody: { fontSize: 15, fontWeight: '700', color: colors.paper },

  cta: {
    height: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: { fontSize: 16, fontWeight: '700', color: colors.onAccent },
  destroy: { textAlign: 'center', fontSize: 13, color: colors.textLow, fontWeight: '600' },
});
