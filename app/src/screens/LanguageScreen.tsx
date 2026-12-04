import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { Text } from '../components/ui/Text';
import { Icon } from '../components/ui/Icon';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { chosenLanguage, LANGUAGES, setLanguage, useT, type Lang } from '../i18n';
import { colors, radius, space } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Language'>;

/** The app's language. English unless one is picked; applies at once. */
export function LanguageScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const t = useT();
  const chosen = chosenLanguage();

  const Row = ({ id, name, detail }: { id: Lang; name: string; detail?: string }) => {
    const on = (chosen ?? 'en') === id;
    return (
      <Pressable
        onPress={() => void setLanguage(id)}
        accessibilityRole="radio"
        accessibilityState={{ checked: on }}
        style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.cardHi }]}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{name}</Text>
          {detail && <Text style={styles.detail}>{detail}</Text>}
        </View>
        {on && <Icon name="check" size={20} color={colors.accent} weight={2.8} />}
      </Pressable>
    );
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + space(2), paddingBottom: insets.bottom + space(8) }]}
    >
      <ScreenHeader title={t('Language')} onBack={() => navigation.goBack()} />
      <View style={styles.group}>
        {LANGUAGES.map((l) => (
          <Row key={l.id} id={l.id} name={l.name} detail={l.name === l.english ? undefined : l.english} />
        ))}
      </View>
      <Text style={styles.foot}>{t('Lesson and song names stay in their original language.')}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: space(4), gap: space(5) },
  group: { borderRadius: radius.xl, backgroundColor: colors.card, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: space(4),
    paddingVertical: space(2.5),
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  name: { fontSize: 16, fontWeight: '700', color: colors.textHi },
  detail: { fontSize: 13, fontWeight: '500', color: colors.textMid, marginTop: 1 },
  foot: { fontSize: 13, lineHeight: 18, fontWeight: '500', color: colors.textMid, textAlign: 'center' },
});
