import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Text, TextInput } from './ui/Text';
import { Icon } from './ui/Icon';
import { redeemSchoolCode, useBilling } from '../billing/billing';
import { useT } from '../i18n';
import { colors, radius, concentric, space } from '../theme/theme';

/**
 * "Have a school code?" A link that opens into a code field. With a code
 * already redeemed it shows the school instead. Used on the Plus page and the
 * lesson page.
 */
export function SchoolCode({ onRedeemed }: { onRedeemed?: (school: string) => void }) {
  const t = useT();
  const billing = useBilling();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);

  if (billing.school) {
    return (
      <View style={styles.pass}>
        <View style={styles.passIcon}>
          <Icon name="check" size={16} color={colors.onAccent} weight={3} />
        </View>
        <Text style={styles.passText}>{t('School code: {school}', { school: billing.school.school })}</Text>
      </View>
    );
  }

  if (!open) {
    return (
      <Pressable onPress={() => setOpen(true)} hitSlop={6} style={styles.link} accessibilityRole="button">
        <Text style={styles.linkText}>{t('Have a school code?')}</Text>
      </Pressable>
    );
  }

  const apply = async () => {
    if (!code.trim() || busy) return;
    setBusy(true);
    const school = await redeemSchoolCode(code);
    setBusy(false);
    if (!school) return setWrong(true);
    onRedeemed?.(school);
  };

  return (
    <View style={styles.box}>
      <Text style={styles.label}>{t('School code')}</Text>
      <View style={styles.row}>
        <TextInput
          autoFocus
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
          style={[styles.input, wrong && { borderColor: colors.danger }]}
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
    </View>
  );
}

const styles = StyleSheet.create({
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  linkText: { fontSize: 14, fontWeight: '700', color: colors.textMid, textDecorationLine: 'underline' },
  box: { gap: space(2), padding: space(4), borderRadius: radius.xl, backgroundColor: colors.card },
  label: { fontSize: 14, fontWeight: '700', color: colors.textHi },
  row: { flexDirection: 'row', gap: space(2) },
  input: {
    flex: 1,
    height: 48,
    paddingHorizontal: space(3.5),
    borderRadius: concentric(radius.xl, space(4)),
    borderWidth: 2,
    borderColor: colors.cardTop,
    color: colors.textHi,
    fontSize: 16,
    letterSpacing: 1,
  },
  apply: { height: 48, paddingHorizontal: space(5), borderRadius: concentric(radius.xl, space(4)), backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  applyText: { fontSize: 15, fontWeight: '800', color: colors.onAccent },
  error: { fontSize: 13, fontWeight: '700', color: colors.danger },
  pass: { flexDirection: 'row', alignItems: 'center', gap: space(3), padding: space(3.5), borderRadius: radius.xl, backgroundColor: colors.successSoft },
  passIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.success, alignItems: 'center', justifyContent: 'center' },
  passText: { flex: 1, fontSize: 14, fontWeight: '700', color: colors.textHi },
});
