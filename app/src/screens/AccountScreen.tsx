import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { Text, TextInput } from '../components/ui/Text';
import { Icon } from '../components/ui/Icon';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { Mascot } from '../components/Mascot';
import { useAccount, signIn, signUp, recoverAccount } from '../online/account';
import { loadLocalState } from '../storage/localStore';
import { useT } from '../i18n';
import { colors, radius, space, DISPLAY } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Account'>;

/** The one-time recovery key, shown after sign-up or a reset. */
export function RecoveryKeyNotice({ value, onDone }: { value: string; onDone: () => void }) {
  const t = useT();
  const [saved, setSaved] = useState(false);
  return (
    <View style={styles.form} accessibilityViewIsModal>
      <Text style={styles.title}>{t('Save your recovery key')}</Text>
      <Text style={styles.body}>
        {t('This key is shown once. Keep it in a password manager or another safe place. Anyone with the key can reset your password, so never send it to support.')}
      </Text>
      <Text selectable style={styles.key}>
        {value}
      </Text>
      <Text style={styles.body}>{t('There is no email recovery. If you lose both your password and this key, we cannot restore access.')}</Text>
      <Check checked={saved} onToggle={() => setSaved((v) => !v)} label={t('I saved the recovery key somewhere safe.')} />
      <PrimaryButton label={t('Continue')} disabled={!saved} onPress={onDone} />
    </View>
  );
}

function Check({ checked, onToggle, label }: { checked: boolean; onToggle: () => void; label: string }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={onToggle} style={styles.check}>
      <View style={[styles.box, checked && styles.boxOn]}>{checked && <Icon name="check" size={15} color={colors.onAccent} weight={3.2} />}</View>
      <Text style={styles.checkText}>{label}</Text>
    </Pressable>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {children}
      {hint && <Text style={styles.hint}>{hint}</Text>}
    </View>
  );
}

/**
 * Sign up, log in, or reset a password with the recovery key.
 *
 * Also the last step of first-run setup (`onboarding`), where "Not now"
 * carries on as a guest: the app works without an account, which only adds
 * a backup of your progress.
 */
export function AccountScreen({ route, navigation }: Props) {
  const { enabled } = useAccount();
  const insets = useSafeAreaInsets();
  const t = useT();
  const onboarding = !!route.params?.onboarding;
  const [mode, setMode] = useState<'signin' | 'signup' | 'recover'>(route.params?.mode ?? 'signup');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [oldKey, setOldKey] = useState('');
  const [newKey, setNewKey] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const signup = mode === 'signup';
  const recovery = mode === 'recover';

  const validId = /^[a-z][a-z0-9_]{2,31}$/.test(username.trim().toLowerCase());
  const longEnough = password.length >= (mode === 'signin' ? 1 : 10);
  const matches = mode === 'signin' || password === confirmation;
  const ready = validId && longEnough && matches && (!signup || accepted) && (!recovery || !!oldKey.trim());

  /** The first thing still wrong, once the learner has tried to submit. */
  const problem = !validId
    ? t('The account ID needs 3 to 32 letters, numbers or underscores, starting with a letter.')
    : !longEnough
      ? t('The password needs at least 10 characters.')
      : !matches
        ? t('The two passwords are not the same.')
        : recovery && !oldKey.trim()
          ? t('Enter your saved recovery key.')
          : signup && !accepted
            ? t('Tick the box to agree before creating the account.')
            : null;

  const changeMode = (next: typeof mode) => {
    setMode(next);
    setError(null);
    setTried(false);
    setPassword('');
    setConfirmation('');
    setOldKey('');
  };

  const home = async () => {
    const { level } = await loadLocalState();
    navigation.reset({ index: 0, routes: [{ name: 'Home', params: { level: level ?? 'beginner' } }] });
  };
  const leave = () => (onboarding ? void home() : navigation.goBack());

  const submit = async () => {
    setTried(true);
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    const result = signup ? await signUp(username, password) : recovery ? await recoverAccount(username, oldKey, password) : await signIn(username, password);
    setBusy(false);
    setPassword('');
    setConfirmation('');
    setOldKey('');
    setTried(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    if (result.recoveryCode) {
      setNewKey(result.recoveryCode);
      return;
    }
    await home();
  };

  const title = signup ? t('Create your account') : recovery ? t('Reset your password') : t('Welcome back');

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space(2), paddingBottom: insets.bottom + space(8) }]}
        showsVerticalScrollIndicator={false}
      >
        {!newKey && !onboarding && (
          <Pressable accessibilityRole="button" accessibilityLabel={t('Back')} onPress={() => navigation.goBack()} hitSlop={10} style={styles.back}>
            <Icon name="back" size={20} color={colors.textHi} weight={2.4} />
          </Pressable>
        )}

        {newKey ? (
          <RecoveryKeyNotice
            value={newKey}
            onDone={() => {
              setNewKey(null);
              if (recovery) changeMode('signin');
              else void home();
            }}
          />
        ) : !enabled ? (
          <View style={styles.form}>
            <Text style={styles.title}>{t('Accounts are offline right now')}</Text>
            <Text style={styles.body}>{t('You can keep practicing on this phone and make an account later in Settings.')}</Text>
            <PrimaryButton label={t('Continue as a guest')} onPress={leave} />
          </View>
        ) : (
          <View style={styles.form}>
            <View style={styles.hero}>
              <Mascot size={92} mood={signup ? 'wave' : recovery ? 'think' : 'cheer'} />
              <Text style={[styles.title, { flex: 1 }]}>{title}</Text>
            </View>

            <Field label={t('Account ID')} hint={signup ? t('3 to 32 letters, numbers or underscores. No email needed.') : undefined}>
              <TextInput
                accessibilityLabel={t('Account ID')}
                placeholder="hazel_fan"
                placeholderTextColor={colors.textLow}
                value={username}
                onChangeText={setUsername}
                maxLength={32}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="username"
                textContentType="username"
                style={styles.input}
              />
            </Field>

            {recovery && (
              <Field label={t('Recovery key')}>
                <TextInput
                  accessibilityLabel={t('Recovery key')}
                  value={oldKey}
                  onChangeText={setOldKey}
                  placeholder="CBR1-…"
                  placeholderTextColor={colors.textLow}
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.input}
                />
              </Field>
            )}

            <Field label={recovery ? t('New password') : t('Password')} hint={mode !== 'signin' ? t('At least 10 characters.') : undefined}>
              <TextInput
                accessibilityLabel={recovery ? t('New password') : t('Password')}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={256}
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                textContentType={mode === 'signin' ? 'password' : 'newPassword'}
                style={styles.input}
              />
            </Field>

            {mode !== 'signin' && (
              <Field label={t('Password again')}>
                <TextInput
                  accessibilityLabel={t('Password again')}
                  value={confirmation}
                  onChangeText={setConfirmation}
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={256}
                  style={styles.input}
                />
              </Field>
            )}

            {signup && (
              <Check
                checked={accepted}
                onToggle={() => setAccepted((v) => !v)}
                label={t(
                  'I agree to the terms and privacy policy, and to backing up my progress, settings and imported score notes, titles and filenames to ClariBuddy’s server in Australia. I can pause or delete the backup later.'
                )}
              />
            )}
            {recovery && <Text style={styles.body}>{t('Your recovery key resets the password, signs out every device and is replaced with a new key.')}</Text>}

            {(error || (tried && problem)) && (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {error ?? problem}
              </Text>
            )}

            <PrimaryButton
              label={signup ? t('Create account') : recovery ? t('Reset password') : t('Log in')}
              loading={busy}
              onPress={() => void submit()}
            />

            <View style={styles.links}>
              <Link label={signup ? t('I already have an account') : t('Create a new account')} disabled={busy} onPress={() => changeMode(signup ? 'signin' : 'signup')} />
              {mode === 'signin' && <Link label={t('Forgot your password?')} disabled={busy} onPress={() => changeMode('recover')} />}
              <Link label={t('Privacy policy and terms')} onPress={() => navigation.navigate('Privacy')} />
              <Link label={onboarding ? t('Not now') : t('Continue without an account')} disabled={busy} onPress={leave} />
            </View>
            {!onboarding && (
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => navigation.navigate('Admin')} hitSlop={4} style={styles.adminLink}>
                <Icon name="shield" size={14} color={colors.textLow} />
                <Text style={styles.adminText}>{t('Admin sign-in')}</Text>
              </Pressable>
            )}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Link({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} hitSlop={4} style={styles.link}>
      <Text style={styles.linkText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: space(5), gap: space(4) },
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.cardHi, alignItems: 'center', justifyContent: 'center' },
  form: { gap: space(4) },
  hero: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  title: { fontFamily: DISPLAY, fontSize: 28, lineHeight: 33, fontWeight: '800', letterSpacing: -0.6, color: colors.textHi },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '500', color: colors.textMid },

  field: { gap: space(2) },
  label: { fontSize: 14, fontWeight: '700', color: colors.textHi },
  hint: { fontSize: 13, lineHeight: 18, fontWeight: '500', color: colors.textMid },
  input: {
    height: 54,
    paddingHorizontal: space(4),
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.cardTop,
    color: colors.textHi,
    backgroundColor: colors.card,
    fontSize: 16,
  },
  key: {
    padding: space(4),
    borderRadius: radius.lg,
    color: colors.accent,
    backgroundColor: colors.card,
    borderWidth: 2,
    borderColor: colors.cardTop,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 17,
    lineHeight: 26,
    overflow: 'hidden',
  },

  check: { flexDirection: 'row', alignItems: 'flex-start', gap: space(3), minHeight: 44 },
  box: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: colors.textLow, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  boxOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  checkText: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: '500', color: colors.textMid },

  error: { fontSize: 14, lineHeight: 20, fontWeight: '700', color: colors.danger },
  links: { alignItems: 'center', gap: space(1) },
  link: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space(3) },
  linkText: { fontSize: 15, fontWeight: '700', color: colors.textMid },
  adminLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space(2), minHeight: 44, marginTop: space(2), borderTopWidth: 1, borderTopColor: colors.line, paddingTop: space(3) },
  adminText: { fontSize: 13, fontWeight: '700', color: colors.textLow },
});
