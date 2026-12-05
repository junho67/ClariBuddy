import React, { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { Text, TextInput } from '../components/ui/Text';
import { Icon } from '../components/ui/Icon';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { Mascot } from '../components/Mascot';
import { searchSchools, type School } from '../data/schools';
import { saveMySchool } from '../storage/school';
import { redeemSchoolCode, useBilling } from '../billing/billing';
import { useT } from '../i18n';
import { colors, radius, concentric, space, type } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'School'>;

type Picked = { id?: string; name: string; place?: string };

/**
 * Onboarding: "Where do you go to school?" Search the list by name (English
 * or Korean) or city, or say you practice on your own. Picking a school asks
 * for the code its music teacher or advisor hands out, which makes Plus and
 * 1:1 lessons free; the code can wait until later.
 */
export function SchoolScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const t = useT();
  const billing = useBilling();
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Picked | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);

  const results = useMemo(() => searchSchools(query), [query]);
  const typed = query.trim();

  const onward = () => navigation.replace('Onboarding');

  const choose = (p: Picked) => {
    setPicked(p);
    setWrong(false);
    void saveMySchool({ kind: 'school', ...(p.id ? { id: p.id } : {}), name: p.name });
  };

  const alone = () => {
    void saveMySchool({ kind: 'alone' });
    onward();
  };

  const apply = async () => {
    if (!code.trim() || busy) return;
    setBusy(true);
    const school = await redeemSchoolCode(code);
    setBusy(false);
    if (!school) setWrong(true);
  };

  // ── Step 2: the school code ──────────────────────────────────────────
  if (picked) {
    const redeemed = billing.school?.school;
    return (
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.screen, { paddingTop: insets.top + space(3) }]}
      >
        <Pressable onPress={() => setPicked(null)} hitSlop={12} style={styles.back} accessibilityRole="button" accessibilityLabel={t('Back')}>
          <Icon name="back" size={22} color={colors.textHi} weight={2.4} />
        </Pressable>

        <View style={styles.codeBody}>
          <View style={styles.schoolCard}>
            <View style={styles.schoolIcon}>
              <Icon name="people" size={22} color={colors.accent} weight={2.2} />
            </View>
            <View style={{ flex: 1 }}>
              <Text raw style={styles.schoolName}>
                {picked.name}
              </Text>
              {!!picked.place && (
                <Text raw style={styles.schoolPlace}>
                  {picked.place}
                </Text>
              )}
            </View>
            <Pressable onPress={() => setPicked(null)} hitSlop={8}>
              <Text style={styles.change}>{t('Change')}</Text>
            </Pressable>
          </View>

          <View style={styles.hazelRow}>
            <Mascot size={92} mood={redeemed ? 'cheer' : 'point'} />
            <View style={styles.say}>
              <Text style={styles.sayText}>
                {redeemed ? t('You’re all set! Plus and 1:1 lessons are free through your school.') : t('Get a school code from your school advisor or music teacher.')}
              </Text>
            </View>
          </View>

          {redeemed ? (
            <View style={styles.pass}>
              <View style={styles.passIcon}>
                <Icon name="check" size={16} color={colors.onAccent} weight={3} />
              </View>
              <Text style={styles.passText}>{t('School code: {school}', { school: redeemed })}</Text>
            </View>
          ) : (
            <View style={styles.codeBox}>
              <Text style={styles.label}>{t('School code')}</Text>
              <View style={styles.codeRow}>
                <TextInput
                  value={code}
                  onChangeText={(v) => {
                    setCode(v);
                    setWrong(false);
                  }}
                  onSubmitEditing={() => void apply()}
                  placeholder={t('Enter code')}
                  placeholderTextColor={colors.textLow}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={32}
                  returnKeyType="done"
                  style={[styles.codeInput, wrong && { borderColor: colors.danger }]}
                  accessibilityLabel={t('School code')}
                />
                <Pressable onPress={() => void apply()} disabled={busy} style={styles.apply} accessibilityRole="button">
                  {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={styles.applyText}>{t('Apply')}</Text>}
                </Pressable>
              </View>
              {wrong && (
                <Text style={styles.error} accessibilityLiveRegion="polite">
                  {t('That code is not valid. Check it with your school.')}
                </Text>
              )}
              <Text style={styles.hint}>{t('With a code, Plus and 1:1 lessons are free.')}</Text>
            </View>
          )}
        </View>

        <View style={[styles.footer, { paddingBottom: insets.bottom + space(4) }]}>
          <PrimaryButton label={redeemed ? t('Continue') : t('No code yet? Add it later')} variant={redeemed ? 'solid' : 'ghost'} onPress={onward} />
        </View>
      </KeyboardAvoidingView>
    );
  }

  // ── Step 1: find the school ──────────────────────────────────────────
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.screen, { paddingTop: insets.top + space(3) }]}
    >
      <Pressable onPress={() => navigation.replace('Welcome')} hitSlop={12} style={styles.back} accessibilityRole="button" accessibilityLabel={t('Back')}>
        <Icon name="back" size={22} color={colors.textHi} weight={2.4} />
      </Pressable>

      <View style={styles.head}>
        <Mascot size={84} mood="think" />
        <View style={styles.say}>
          <Text style={styles.sayTitle}>{t('Where do you go to school?')}</Text>
        </View>
      </View>

      <View style={styles.search}>
        <Icon name="search" size={18} color={colors.textMid} weight={2.2} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('Type your school’s name')}
          placeholderTextColor={colors.textLow}
          autoCorrect={false}
          autoCapitalize="words"
          returnKeyType="search"
          style={styles.searchInput}
          accessibilityLabel={t('Search for your school')}
        />
        {!!query && (
          <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityLabel={t('Clear')}>
            <Icon name="close" size={16} color={colors.textMid} weight={2.4} />
          </Pressable>
        )}
      </View>

      {!typed && <Text style={styles.section}>{t('International schools in Korea')}</Text>}

      <FlatList
        data={results}
        keyExtractor={(s) => s.id}
        keyboardShouldPersistTaps="handled"
        style={styles.list}
        contentContainerStyle={styles.listIn}
        renderItem={({ item }) => <Row school={item} onPress={() => choose({ id: item.id, name: item.name, place: placeOf(item) })} />}
        ListEmptyComponent={
          typed ? <Text style={styles.empty}>{t('No school by that name in the list.')}</Text> : null
        }
        ListFooterComponent={
          typed.length >= 2 ? (
            <Pressable
              onPress={() => choose({ name: typed })}
              style={({ pressed }) => [styles.row, styles.custom, pressed && { backgroundColor: colors.cardHi }]}
              accessibilityRole="button"
            >
              <Icon name="plus" size={18} color={colors.accent} weight={2.6} />
              <View style={{ flex: 1 }}>
                <Text style={styles.customText}>{t('My school isn’t listed')}</Text>
                <Text raw style={styles.rowPlace}>
                  {t('Use “{name}”', { name: typed })}
                </Text>
              </View>
            </Pressable>
          ) : null
        }
      />

      <View style={[styles.footer, { paddingBottom: insets.bottom + space(4) }]}>
        <PrimaryButton label={t('I’m practicing on my own')} variant="ghost" onPress={alone} />
      </View>
    </KeyboardAvoidingView>
  );
}

const placeOf = (s: School) => (s.city === s.country ? s.city : `${s.city}, ${s.country}`);

function Row({ school, onPress }: { school: School; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.cardHi }]} accessibilityRole="button">
      <View style={{ flex: 1 }}>
        <Text raw style={styles.rowName} numberOfLines={2}>
          {school.name}
        </Text>
        <Text raw style={styles.rowPlace} numberOfLines={1}>
          {school.ko ? `${school.ko} · ${placeOf(school)}` : placeOf(school)}
        </Text>
      </View>
      <Icon name="chevron" size={16} color={colors.textLow} weight={2.2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  back: { width: 44, height: 44, marginLeft: space(3), alignItems: 'center', justifyContent: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingHorizontal: space(5), marginTop: space(1) },
  say: {
    flex: 1,
    paddingHorizontal: space(4),
    paddingVertical: space(3),
    borderRadius: radius.xl,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  sayTitle: { ...type.displayS },
  sayText: { fontSize: 15, lineHeight: 21, fontWeight: '700', color: colors.textHi },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(2.5),
    marginHorizontal: space(5),
    marginTop: space(5),
    paddingHorizontal: space(4),
    height: 52,
    borderRadius: radius.xl,
    backgroundColor: colors.card,
    borderWidth: 2,
    borderColor: colors.cardTop,
  },
  // The box around it shows focus; the browser's own outline would double it.
  searchInput: { flex: 1, height: '100%', color: colors.textHi, fontSize: 16, fontWeight: '600', ...(Platform.OS === 'web' ? ({ outlineWidth: 0 } as object) : {}) },
  section: { ...type.label, color: colors.textMid, fontSize: 13, marginHorizontal: space(6), marginTop: space(5) },
  list: { flex: 1, marginTop: space(2) },
  listIn: { paddingHorizontal: space(5), paddingTop: space(1), paddingBottom: space(4), gap: space(2) },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    minHeight: 60,
    paddingHorizontal: space(4),
    paddingVertical: space(3),
    borderRadius: radius.xl,
    backgroundColor: colors.card,
  },
  rowName: { fontSize: 16, fontWeight: '800', color: colors.textHi },
  rowPlace: { fontSize: 13, fontWeight: '600', color: colors.textMid, marginTop: 2 },
  custom: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.cardTop, backgroundColor: 'transparent' },
  customText: { fontSize: 15, fontWeight: '800', color: colors.accent },
  empty: { fontSize: 14, fontWeight: '600', color: colors.textMid, textAlign: 'center', paddingVertical: space(4) },
  footer: { paddingHorizontal: space(5), paddingTop: space(2), borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },

  codeBody: { flex: 1, paddingHorizontal: space(5), gap: space(5), marginTop: space(2) },
  schoolCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    padding: space(4),
    borderRadius: radius.xl,
    backgroundColor: colors.card,
  },
  schoolIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  schoolName: { fontSize: 17, fontWeight: '800', color: colors.textHi },
  schoolPlace: { fontSize: 13, fontWeight: '600', color: colors.textMid, marginTop: 2 },
  change: { fontSize: 14, fontWeight: '800', color: colors.accent },
  hazelRow: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  codeBox: { gap: space(2.5), padding: space(4), borderRadius: radius.xl, backgroundColor: colors.card },
  label: { fontSize: 14, fontWeight: '800', color: colors.textHi },
  codeRow: { flexDirection: 'row', gap: space(2) },
  codeInput: {
    flex: 1,
    height: 52,
    paddingHorizontal: space(3.5),
    borderRadius: concentric(radius.xl, space(4)),
    borderWidth: 2,
    borderColor: colors.cardTop,
    color: colors.textHi,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  apply: { height: 52, paddingHorizontal: space(5), borderRadius: concentric(radius.xl, space(4)), backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  applyText: { fontSize: 15, fontWeight: '800', color: colors.onAccent },
  error: { fontSize: 13, fontWeight: '700', color: colors.danger },
  hint: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: colors.textMid },
  pass: { flexDirection: 'row', alignItems: 'center', gap: space(3), padding: space(4), borderRadius: radius.xl, backgroundColor: colors.successSoft },
  passIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.success, alignItems: 'center', justifyContent: 'center' },
  passText: { flex: 1, fontSize: 15, fontWeight: '800', color: colors.textHi },
});
