import React, { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { Text } from '../components/ui/Text';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { TuningPanel, type TuningNote } from '../components/TuningPanel';
import { findInstrument } from '../data/instruments';
import { A4_HZ } from '../audio/tuning';
import { useTuner } from '../hooks/useTuner';
import { useLocalState } from '../storage/useLocalState';
import { useT } from '../i18n';
import { colors, space } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Tuner'>;

/** A tuner for the learner's clarinet, opened from the Drills tab. */
export function TunerScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const t = useT();
  const { state } = useLocalState();
  const instrument = findInstrument(state.instrumentId);
  const { reading, micError } = useTuner(instrument.transposition);
  const [target, setTarget] = useState<TuningNote>('G4');

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + space(2), paddingBottom: insets.bottom + space(10) }]}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader title={t('Tuning')} onBack={() => navigation.goBack()} />
      <Text raw style={styles.caption}>
        {`${t(instrument.name)} · A = ${A4_HZ} Hz`}
      </Text>
      <TuningPanel reading={reading} target={target} onTarget={setTarget} />
      {micError && <Text style={styles.warn}>Can't use the microphone. Check the permission.</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: space(5), gap: space(4) },
  caption: { fontSize: 13, fontWeight: '700', color: colors.textMid, textAlign: 'center', marginTop: -space(2) },
  warn: { fontSize: 14, fontWeight: '700', color: colors.danger, textAlign: 'center' },
});
