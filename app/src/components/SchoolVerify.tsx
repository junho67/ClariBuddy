import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text, TextInput } from './ui/Text';
import { Icon } from './ui/Icon';
import { useBilling } from '../billing/billing';
import { sendSchoolCode, verifySchoolCode, type Partner } from '../online/school';
import { ApiError } from '../online/client';
import { useT } from '../i18n';
import { colors, radius, concentric, space } from '../theme/theme';

const RESEND_AFTER_S = 30;

/**
 * "Verify with your school email": type the school address, get a six-digit
 * code by email, type it back. Once verified it shows the school instead.
 *
 * `collapsed` starts as a one-line link (the Plus and lesson pages); the
 * school step of onboarding shows the form straight away.
 */
export function SchoolVerify({
  partner,
  collapsed = false,
  onVerified,
}: {
  /** The school picked in onboarding, to show its domain in the example. */
  partner?: Partner | null;
  collapsed?: boolean;
  onVerified?: (school: string) => void;
}) {
  const t = useT();
  const billing = useBilling();
  const [open, setOpen] = useState(!collapsed);
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(0);

  // Counts down until "Send again" is offered.
  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  if (billing.school) {
    return (
      <View style={styles.pass} accessibilityLiveRegion="polite">
        <View style={styles.passIcon}>
          <Icon name="check" size={16} color={colors.onAccent} weight={3} />
        </View>
        <View style={{ flex: 1 }}>
          <Text raw style={styles.passText}>
            {billing.school.school}
          </Text>
          <Text style={styles.passSub}>{t('School verified: Plus and 1:1 lessons are free.')}</Text>
        </View>
      </View>
    );
  }

  if (!open) {
    return (
      <Pressable onPress={() => setOpen(true)} hitSlop={6} style={styles.link} accessibilityRole="button">
        <Text style={styles.linkText}>{t('At a partner school? Verify your school email')}</Text>
      </Pressable>
    );
  }

  const fail = (e: unknown) => setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');

  const send = async () => {
    const address = email.trim();
    if (busy) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return setError('Enter your school email address.');
    setBusy(true);
    setError(null);
    try {
      await sendSchoolCode(address);
      setSentTo(address);
      setCode('');
      setWait(RESEND_AFTER_S);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (busy || code.replace(/\D/g, '').length !== 6) return;
    setBusy(true);
    setError(null);
    try {
      const school = await verifySchoolCode(code);
      onVerified?.(school);
    } catch (e) {
      fail(e);
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  const example = partner?.domains[0] ? `name@${partner.domains[0]}` : 'name@school.org';

  // ── Step 2: the code from the email ─────────────────────────────────
  if (sentTo) {
    return (
      <View style={styles.box}>
        <Text style={styles.label}>{t('Enter the 6-digit code')}</Text>
        <Text style={styles.hint}>{t('We sent it to {email}. It works for 10 minutes.', { email: sentTo })}</Text>
        <View style={styles.row}>
          <TextInput
            autoFocus
            value={code}
            onChangeText={(v) => {
              const digits = v.replace(/\D/g, '').slice(0, 6);
              setCode(digits);
              setError(null);
            }}
            onSubmitEditing={() => void verify()}
            placeholder="123456"
            placeholderTextColor={colors.textLow}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
            maxLength={6}
            returnKeyType="done"
            style={[styles.input, styles.codeInput, !!error && { borderColor: colors.danger }]}
            accessibilityLabel={t('Enter the 6-digit code')}
          />
          <Pressable
            onPress={() => void verify()}
            disabled={busy || code.length !== 6}
            style={[styles.go, (busy || code.length !== 6) && styles.goOff]}
            accessibilityRole="button"
          >
            {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={styles.goText}>{t('Verify')}</Text>}
          </Pressable>
        </View>
        {!!error && (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        )}
        <View style={styles.links}>
          <Pressable
            onPress={() => {
              setSentTo(null);
              setError(null);
            }}
            hitSlop={8}
            accessibilityRole="button"
          >
            <Text style={styles.smallLink}>{t('Change email')}</Text>
          </Pressable>
          {wait > 0 ? (
            <Text style={styles.waitText}>{t('Send again in {n}s', { n: wait })}</Text>
          ) : (
            <Pressable onPress={() => void send()} hitSlop={8} accessibilityRole="button">
              <Text style={styles.smallLink}>{t('Send again')}</Text>
            </Pressable>
          )}
        </View>
        <Text style={styles.hint}>{t('No email? Check your spam folder.')}</Text>
      </View>
    );
  }

  // ── Step 1: the school address ──────────────────────────────────────
  return (
    <View style={styles.box}>
      <Text style={styles.label}>{t('School email')}</Text>
      <View style={styles.row}>
        <TextInput
          value={email}
          onChangeText={(v) => {
            setEmail(v);
            setError(null);
          }}
          onSubmitEditing={() => void send()}
          placeholder={example}
          placeholderTextColor={colors.textLow}
          keyboardType="email-address"
          textContentType="emailAddress"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={254}
          returnKeyType="send"
          style={[styles.input, !!error && { borderColor: colors.danger }]}
          accessibilityLabel={t('School email')}
        />
        <Pressable onPress={() => void send()} disabled={busy} style={[styles.go, busy && styles.goOff]} accessibilityRole="button">
          {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={styles.goText}>{t('Send code')}</Text>}
        </Pressable>
      </View>
      {!!error && (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
      <Text style={styles.hint}>{t('We email you a code to check you are at the school. We don’t keep your address.')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  linkText: { fontSize: 14, fontWeight: '700', color: colors.textMid, textDecorationLine: 'underline', textAlign: 'center' },
  box: { gap: space(2.5), padding: space(4), borderRadius: radius.xl, backgroundColor: colors.card },
  label: { fontSize: 14, fontWeight: '800', color: colors.textHi },
  row: { flexDirection: 'row', gap: space(2) },
  input: {
    flex: 1,
    minWidth: 0,
    height: 52,
    paddingHorizontal: space(3.5),
    borderRadius: concentric(radius.xl, space(4)),
    borderWidth: 2,
    borderColor: colors.cardTop,
    color: colors.textHi,
    fontSize: 16,
    fontWeight: '600',
  },
  codeInput: { fontSize: 22, fontWeight: '800', letterSpacing: 6 },
  go: { height: 52, paddingHorizontal: space(4), borderRadius: concentric(radius.xl, space(4)), backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  goOff: { opacity: 0.5 },
  goText: { fontSize: 15, fontWeight: '800', color: colors.onAccent },
  error: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: colors.danger },
  hint: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: colors.textMid },
  links: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  smallLink: { fontSize: 14, fontWeight: '800', color: colors.accent },
  waitText: { fontSize: 13, fontWeight: '600', color: colors.textLow },
  pass: { flexDirection: 'row', alignItems: 'center', gap: space(3), padding: space(3.5), borderRadius: radius.xl, backgroundColor: colors.successSoft },
  passIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.success, alignItems: 'center', justifyContent: 'center' },
  passText: { fontSize: 15, fontWeight: '800', color: colors.textHi },
  passSub: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: colors.textMid, marginTop: 2 },
});
