import React, { useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import Constants from 'expo-constants';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { Text } from './ui/Text';
import { Icon, type IconName } from './ui/Icon';
import { findInstrument } from '../data/instruments';
import { SKIN_BY_FUR } from '../data/skins';
import { replayTours, resetLocalState, setDailyGoal, setHomeMode, setPlainScore, type LocalState } from '../storage/localStore';
import { ALL_TOURS } from './tour/tours';
import { LEVEL_LABEL } from '../data/curriculum';
import { hasPlus, PLUS_FOR_SALE, PLUS_FREE, useBilling } from '../billing/billing';
import { chosenLanguage, currentLanguage, LANGUAGES, useT } from '../i18n';
import { clearCalibration } from '../vision/calibrationStore';
import { signOut, useAccount } from '../online/account';
import { disableReminders, enableReminders, remindersSupported } from '../notifications/reminders';
import { colors, radius, space, DISPLAY } from '../theme/theme';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const GOALS = [20, 30, 50, 80];
/** Reminder times offered, as 24-hour hours. */
const REMIND_AT = [8, 12, 17, 19, 21];
const hourLabel = (h: number) => (h === 12 ? '12 PM' : h > 12 ? `${h - 12} PM` : `${h} AM`);

/**
 * Settings, at the foot of the Stats screen: the daily goal, which path Home
 * shows, the clarinet, Hazel's closet, the finger camera, and starting over.
 * The two that throw something away ask for a second tap.
 */
export function SettingsPanel({ state, onChanged }: { state: LocalState; onChanged: () => void }) {
  const nav = useNavigation<Nav>();
  const t = useT();
  const billing = useBilling();
  const plus = hasPlus(billing);
  const languageName = chosenLanguage() ? LANGUAGES.find((l) => l.id === currentLanguage())?.name ?? '' : t('Same as my phone');
  const [confirm, setConfirm] = useState<'camera' | 'reset' | 'signout' | null>(null);
  const account = useAccount();
  const [accountNote,setAccountNote] = useState<string | null>(null);

  // Logging out clears this device's progress (the account keeps it).
  const logOut = async () => {
    if (confirm !== 'signout') return setConfirm('signout');
    setConfirm(null);
    try { await signOut();onChanged(); }
    catch(e){setAccountNote(e instanceof Error?e.message:t('Could not log out. Try again.'));}
  };
  const [cameraCleared, setCameraCleared] = useState(false);
  const [reminderNote, setReminderNote] = useState<string | null>(null);

  const chooseReminder = async (hour: number | null) => {
    setReminderNote(null);
    if (hour === null) {
      await disableReminders();
    } else if (!(await enableReminders(hour, 0))) {
      setReminderNote(t('Notifications are off for ClariBuddy. Turn them on in your phone’s Settings.'));
    }
    onChanged();
  };
  const homeMode = state.homeMode ?? 'course';

  const forgetCamera = async () => {
    if (confirm !== 'camera') return setConfirm('camera');
    await clearCalibration();
    setConfirm(null);
    setCameraCleared(true);
  };

  const resetAll = async () => {
    if (confirm !== 'reset') return setConfirm('reset');
    await resetLocalState();
    await clearCalibration();
    nav.reset({ index: 0, routes: [{ name: 'Welcome' }] });
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Icon name="gear" size={20} color={colors.textHi} weight={1.8} />
        <Text style={styles.h2}>{t('Settings')}</Text>
      </View>

      <Group title={PLUS_FOR_SALE || PLUS_FREE ? t('Plus and lessons') : t('Lessons')}>
        {(PLUS_FOR_SALE || PLUS_FREE) && (
          <LinkRow
            icon="crown"
            label="ClariBuddy Plus"
            value={PLUS_FREE && !plus ? t('Free') : billing.school ? billing.school.school : plus ? t('Active') : t('700 more scores')}
            onPress={() => nav.navigate('Paywall', { from: 'settings' })}
          />
        )}
        <LinkRow icon="video" label={t('1:1 lesson')} onPress={() => nav.navigate('Tutoring')} />
        <LinkRow
          icon="people"
          label={t('School')}
          value={billing.school?.school}
          onPress={() => nav.navigate('School', { from: 'settings' })}
        />
        {PLUS_FOR_SALE && !PLUS_FREE && <LinkRow icon="card" label={t('Payment methods')} onPress={() => nav.navigate('PaymentMethods')} />}
      </Group>

      <Group title={t('Account')}>
        {account.signedIn ? (
          <>
            <View style={[styles.row, styles.rowInline]}>
              <View style={styles.rowHead}>
                <Icon name="user" size={18} color={colors.textMid} weight={1.8} />
                <Text style={styles.rowLabel} numberOfLines={1}>
                  {account.username}
                </Text>
              </View>
              <Text style={styles.synced}>{account.syncStatus}</Text>
            </View>
            <ActionRow
              label={confirm === 'signout' ? t('Tap again: log out of this device') : t('Log out')}
              tone={confirm === 'signout' ? 'danger' : 'normal'}
              onPress={() => void logOut()}
            />
          </>
        ) : (
          <>
            <LinkRow icon="user" label={t('Create an account')} onPress={() => nav.navigate('Account', { mode: 'signup' })} />
            <LinkRow icon="lock" label={t('Log in')} onPress={() => nav.navigate('Account', { mode: 'signin' })} />
          </>
        )}
        <LinkRow icon="shield" label={t('Backups and deletion')} onPress={() => nav.navigate('AccountManage')} />
        {accountNote && <Text style={styles.note}>{accountNote}</Text>}
        {account.admin && <LinkRow icon="gear" label={t('Admin')} onPress={() => nav.navigate('Admin')} />}
      </Group>

      <Group title={t('Practice')}>
        <LinkRow
          icon="trophy"
          label={t('My level')}
          value={t(LEVEL_LABEL[state.level ?? 'beginner'])}
          onPress={() => nav.navigate('LevelCheck', { next: 'back' })}
        />
        <LinkRow
          icon="spark"
          label={t('Show me around again')}
          onPress={() => void replayTours(ALL_TOURS).then(() => nav.navigate('HomeTab'))}
        />
        <View style={[styles.row, styles.rowInline]}>
          <View style={[styles.rowHead, { flex: 1 }]}>
            <Icon name="sheet" size={18} color={colors.textMid} weight={1.8} />
            <Text style={[styles.rowLabel, { flex: 1 }]}>{t('Plain sheet music')}</Text>
          </View>
          <Switch
            value={!!state.plainScore}
            onValueChange={(v) => void setPlainScore(v).then(onChanged)}
            trackColor={{ true: colors.accent, false: colors.cardTop }}
            thumbColor="#FFFFFF"
            accessibilityLabel={t('Plain sheet music')}
          />
        </View>
        <Row icon="target" label={t('Daily XP goal')}>
          <View style={styles.chips}>
            {GOALS.map((g) => (
              <Chip key={g} label={`${g}`} on={state.dailyGoal === g} onPress={() => void setDailyGoal(g).then(onChanged)} />
            ))}
          </View>
        </Row>
        <Row icon="home" label={t('Home shows')}>
          <View style={styles.chips}>
            <Chip label={t('Course')} on={homeMode === 'course'} onPress={() => void setHomeMode('course').then(onChanged)} />
            <Chip label={t('Concert')} on={homeMode === 'concert'} onPress={() => void setHomeMode('concert').then(onChanged)} />
          </View>
        </Row>
      </Group>

      <Group title={t('Reminders')}>
        <Row icon="calendar" label={t('Daily practice reminder')}>
          {remindersSupported() ? (
            <View style={[styles.chips, styles.wrapChips]}>
              <Chip label={t('Off')} on={!state.reminder} onPress={() => void chooseReminder(null)} />
              {REMIND_AT.map((h) => (
                <Chip key={h} label={hourLabel(h)} on={state.reminder?.hour === h} onPress={() => void chooseReminder(h)} />
              ))}
            </View>
          ) : (
            <Text style={styles.note}>{t('Reminders work in the phone app.')}</Text>
          )}
          {reminderNote && <Text style={styles.note}>{reminderNote}</Text>}
        </Row>
      </Group>

      <Group title={t('You')}>
        <LinkRow icon="globe" label={t('Language')} value={languageName} onPress={() => nav.navigate('Language')} />
        <LinkRow
          icon="clarinet"
          label={t('My clarinet')}
          value={findInstrument(state.instrumentId).name}
          onPress={() => nav.navigate('ClarinetSelect', { next: 'back' })}
        />
        <LinkRow icon="spark" label={t("Hazel's closet")} value={SKIN_BY_FUR[state.fur]?.name ?? 'Classic'} onPress={() => nav.navigate('Shop')} />
      </Group>

      <Group title={t('Finger camera')}>
        <LinkRow icon="camera" label={t('Set up the camera')} onPress={() => nav.navigate('FingerCalibration')} />
        <ActionRow
          label={cameraCleared ? t('The camera starts fresh next time') : confirm === 'camera' ? t('Tap again to forget') : t('Forget what the camera learned')}
          tone={confirm === 'camera' ? 'danger' : 'normal'}
          onPress={() => void forgetCamera()}
        />
      </Group>

      <Group title={t('Start over')}>
        <ActionRow
          label={confirm === 'reset' ? t('Tap again: erase everything') : t('Reset all progress')}
          tone="danger"
          onPress={() => void resetAll()}
        />
      </Group>

      <Group title={t('Help')}>
        <LinkRow icon="user" label={t('Help and support')} onPress={() => nav.navigate('Support')} />
        <LinkRow icon="lock" label={t('Privacy and terms')} onPress={() => nav.navigate('Privacy')} />
      </Group>

      <Text raw style={styles.about}>
        ClariBuddy {Constants.expoConfig?.version ?? ''}
        {'\n'}
        {t('Bookshelf, collection and dock adapted from componentry.dev (MIT)')}
      </Text>
    </View>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: space(2) }}>
      <Text style={styles.groupTitle}>{title.toUpperCase()}</Text>
      <View style={styles.group}>{children}</View>
    </View>
  );
}

function Row({ icon, label, children }: { icon: IconName; label: string; children: React.ReactNode }) {
  return (
    <View style={styles.row}>
      <View style={styles.rowHead}>
        <Icon name={icon} size={18} color={colors.textMid} weight={1.8} />
        <Text style={styles.rowLabel}>{label}</Text>
      </View>
      {children}
    </View>
  );
}

function LinkRow({ icon, label, value, onPress }: { icon: IconName; label: string; value?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, styles.rowInline, pressed && styles.rowPressed]}>
      <View style={styles.rowHead}>
        <Icon name={icon} size={18} color={colors.textMid} weight={1.8} />
        <Text style={styles.rowLabel}>{label}</Text>
      </View>
      <View style={styles.rowEnd}>
        {value && <Text style={styles.rowValue}>{value}</Text>}
        <Icon name="chevron" size={16} color={colors.textLow} weight={2} />
      </View>
    </Pressable>
  );
}

function ActionRow({ label, tone, onPress }: { label: string; tone: 'normal' | 'danger'; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
      <Text style={[styles.action, tone === 'danger' && { color: colors.danger }]}>{label}</Text>
    </Pressable>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, on && styles.chipOn]}>
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space(4), marginTop: space(4) },
  head: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  h2: { fontFamily: DISPLAY, fontSize: 22, fontWeight: '800', color: colors.textHi },
  groupTitle: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2, color: colors.textLow, marginLeft: space(1) },
  group: { borderRadius: radius.xl, backgroundColor: colors.card, overflow: 'hidden' },
  row: {
    paddingHorizontal: space(4),
    paddingVertical: space(3.5),
    gap: space(3),
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  rowInline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowPressed: { backgroundColor: colors.cardHi },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  rowLabel: { fontSize: 15, fontWeight: '700', color: colors.textHi },
  rowEnd: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  rowValue: { fontSize: 14, fontWeight: '600', color: colors.textMid },
  synced: { fontSize: 12, fontWeight: '800', color: colors.success },
  action: { fontSize: 15, fontWeight: '700', color: colors.textHi },
  chips: { flexDirection: 'row', gap: space(2) },
  wrapChips: { flexWrap: 'wrap' },
  note: { fontSize: 12, lineHeight: 17, fontWeight: '600', color: colors.textLow },
  chip: { paddingHorizontal: space(3.5), height: 32, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.cardHi },
  chipOn: { backgroundColor: colors.accent },
  chipText: { fontSize: 13, fontWeight: '800', color: colors.textMid },
  chipTextOn: { color: colors.onAccent },
  about: { fontSize: 11, lineHeight: 16, color: colors.textLow, textAlign: 'center', marginTop: space(2) },
});
