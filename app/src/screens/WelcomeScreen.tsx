import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { Text } from '../components/ui/Text';
import { Icon } from '../components/ui/Icon';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { Mascot } from '../components/Mascot';
import { chosenLanguage, LANGUAGES, setLanguage, useT, type Lang } from '../i18n';
import { colors, radius, space, type } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Welcome'>;

const HELLO: Record<Lang, string> = {
  en: 'Hello!',
  ko: '안녕하세요!',
  ja: 'こんにちは！',
  zh: '你好！',
  es: '¡Hola!',
  fr: 'Bonjour !',
  de: 'Hallo!',
};

/** The phone's language, if the app has it. */
function phoneLanguage(): Lang {
  try {
    const tag = Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2).toLowerCase();
    return LANGUAGES.some((l) => l.id === tag) ? (tag as Lang) : 'en';
  } catch {
    return 'en';
  }
}

/**
 * The very first screen: pick the app's language. Tapping one switches the
 * app at once, so this screen itself shows what it will look like.
 */
export function WelcomeScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const t = useT();
  const [sel, setSel] = useState<Lang>(() => chosenLanguage() ?? phoneLanguage());
  const [hello, setHello] = useState(0);

  // Show the guess straight away; nothing is saved until a tap or Continue.
  useEffect(() => {
    void setLanguage(sel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Hazel says hello in every language, one after another.
  useEffect(() => {
    const id = setInterval(() => setHello((n) => (n + 1) % LANGUAGES.length), 1600);
    return () => clearInterval(id);
  }, []);

  const pick = (id: Lang) => {
    setSel(id);
    void setLanguage(id);
  };

  const next = async () => {
    await setLanguage(sel);
    navigation.replace('School');
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + space(4) }]}>
      <View style={styles.top}>
        <View style={styles.hazel}>
          <View style={styles.spot} />
          <Mascot size={150} mood="wave" />
        </View>
        <View style={styles.bubble}>
          <Text raw style={styles.hello}>
            {HELLO[LANGUAGES[hello].id]}
          </Text>
        </View>
        <Text style={styles.title}>{t('Choose your language')}</Text>
        <Text style={styles.sub}>{t('You can change it any time in Settings.')}</Text>
      </View>

      <ScrollView style={styles.list} contentContainerStyle={styles.listIn} showsVerticalScrollIndicator={false}>
        {LANGUAGES.map((l) => {
          const on = sel === l.id;
          return (
            <Pressable
              key={l.id}
              onPress={() => pick(l.id)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              style={({ pressed }) => [styles.row, on && styles.rowOn, pressed && !on && { backgroundColor: colors.cardHi }]}
            >
              <View style={{ flex: 1 }}>
                <Text raw style={[styles.name, on && { color: colors.accent }]}>
                  {l.name}
                </Text>
                {l.name !== l.english && (
                  <Text raw style={styles.english}>
                    {l.english}
                  </Text>
                )}
              </View>
              <View style={[styles.radio, on && styles.radioOn]}>
                {on && <Icon name="check" size={14} color={colors.onAccent} weight={3.2} />}
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + space(4) }]}>
        <PrimaryButton label={t('Continue')} onPress={() => void next()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  top: { alignItems: 'center', paddingHorizontal: space(6) },
  hazel: { alignItems: 'center', justifyContent: 'center', height: 160 },
  spot: { position: 'absolute', width: 150, height: 150, borderRadius: 75, backgroundColor: colors.accentSoft },
  bubble: {
    marginTop: space(1),
    paddingHorizontal: space(4),
    paddingVertical: space(1.5),
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  hello: { fontSize: 15, fontWeight: '800', color: colors.textHi },
  title: { ...type.displayM, textAlign: 'center', marginTop: space(4) },
  sub: { ...type.body, color: colors.textMid, textAlign: 'center', marginTop: space(1.5) },
  list: { flex: 1, marginTop: space(5) },
  listIn: { paddingHorizontal: space(5), gap: space(2), paddingBottom: space(4) },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 58,
    paddingHorizontal: space(4),
    paddingVertical: space(2.5),
    borderRadius: radius.xl,
    backgroundColor: colors.card,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  rowOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  name: { fontSize: 17, fontWeight: '800', color: colors.textHi },
  english: { fontSize: 13, fontWeight: '600', color: colors.textMid, marginTop: 1 },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.cardTop,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  footer: { paddingHorizontal: space(6), paddingTop: space(2) },
});
