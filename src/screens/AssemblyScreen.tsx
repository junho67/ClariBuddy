import React, { useState } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { Text } from '../components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { Clarinet3D } from '../components/Clarinet3D';
import { ProgressSegments } from '../components/ui/ProgressSegments';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { MascotSays } from '../components/Mascot';
import { colors, radius, space, type } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Assembly'>;

interface Step {
  title: string;
  body: string;
  tip?: string;
}

/**
 * Assembly order matches how the instrument is actually put together: the reed
 * goes on first while the mouthpiece is still free, then the joints are built
 * up from the bell so nothing is gripped by the keywork.
 */
const STEPS: Step[] = [
  { title: 'Lay out 5 parts', body: 'Mouthpiece · barrel · upper · lower · bell', tip: 'Grease the corks 🧈' },
  { title: 'Reed on mouthpiece', body: 'Flat side, tips lined up. Ligature snug.', tip: 'Reed faces your lip 👄' },
  { title: 'Bell → lower joint', body: 'Twist it on gently.', tip: 'Hold the wood, not keys' },
  { title: 'Upper → lower', body: 'Line up the bridge key.', tip: 'Press the rings first 💍' },
  { title: 'Barrel on top', body: 'Twist onto the upper joint.' },
  { title: 'Mouthpiece last', body: 'Reed faces you.', tip: 'Wrong way = no sound!' },
  { title: 'Done! 🎉', body: 'Straight line, reed centered.', tip: 'Swab it dry after playing' },
];

export function AssemblyScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(0);

  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + space(2) }]}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={styles.back}>
          <Text style={styles.backIcon}>‹</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Assembly</Text>
        <Text style={styles.counter}>
          {step + 1}/{STEPS.length}
        </Text>
      </View>

      <View style={styles.segments}>
        <ProgressSegments count={STEPS.length} index={step} />
      </View>

      <Clarinet3D
        style={styles.gl}
        framing="assembly"
        assemblyStep={step}
        autoRotate
        interactive
      />

      <View style={[styles.panel, { paddingBottom: insets.bottom + space(4) }]}>
        <Text style={styles.stepTitle}>{current.title}</Text>
        <Text style={styles.stepBody}>{current.body}</Text>
        {current.tip && (
          <MascotSays size={64} mood={isLast ? 'cheer' : 'point'} message={current.tip} style={styles.tip} />
        )}

        <View style={styles.actions}>
          <Pressable
            onPress={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0}
            style={({ pressed }) => [
              styles.prev,
              step === 0 && styles.prevDisabled,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.prevText}>Back</Text>
          </Pressable>
          <PrimaryButton
            label={isLast ? 'Finish' : 'Next step'}
            onPress={() => (isLast ? navigation.goBack() : setStep((s) => s + 1))}
            style={styles.next}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space(4),
    paddingBottom: space(2),
  },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  backIcon: { color: colors.textHi, fontSize: 30, fontWeight: '600', marginTop: -4 },
  headerTitle: { ...type.section, fontSize: 17 },
  counter: { ...type.micro, width: 40, textAlign: 'right' },
  segments: { paddingHorizontal: space(5), paddingBottom: space(2) },

  gl: { flex: 1 },

  panel: {
    backgroundColor: colors.bgRaise,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderTopWidth: 1,
    borderColor: colors.line,
    paddingTop: space(5),
    paddingHorizontal: space(5),
  },
  stepTitle: { ...type.section, fontSize: 20 },
  stepBody: { ...type.body, marginTop: space(3) },
  tip: { marginTop: space(4) },

  actions: { flexDirection: 'row', gap: space(3), marginTop: space(6) },
  prev: {
    height: 58,
    paddingHorizontal: space(6),
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.lineHi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prevDisabled: { opacity: 0.3 },
  pressed: { opacity: 0.85 },
  prevText: { ...type.label, fontSize: 15, color: colors.textMid },
  next: { flex: 1 },
});
