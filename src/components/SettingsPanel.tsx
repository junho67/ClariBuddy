import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Constants from 'expo-constants';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { Text } from './ui/Text';
import { Icon, type IconName } from './ui/Icon';
import { findInstrument } from '../data/instruments';
import { SKIN_BY_FUR } from '../data/skins';
import { resetLocalState, setDailyGoal, setHomeMode, type LocalState } from '../storage/localStore';
import { clearCalibration } from '../vision/calibrationStore';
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
  const [confirm, setConfirm] = useState<'camera' | 'reset' | null>(null);
  const [cameraCleared, setCameraCleared] = useState(false);
  const [reminderNote, setReminderNote] = useState<string | null>(null);

  const chooseReminder = async (hour: number | null) => {
    setReminderNote(null);
    if (hour === null) {
      await disableReminders();
    } else if (!(await enableReminders(hour, 0))) {
      setReminderNote('Notifications are off for ClariBuddy. Turn them on in your phone’s Settings.');
    }
    onChanged();
  };
  const homeMode = state.homeMode ?? (state.level === 'experienced' ? 'concert' : 'course');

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
    nav.reset({ index: 0, routes: [{ name: 'Onboarding' }] });
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Icon name="gear" size={20} color={colors.textHi} weight={1.8} />
        <Text style={styles.h2}>Settings</Text>
      </View>

      <Group title="Practice">
        <Row icon="target" label="Daily XP goal">
          <View style={styles.chips}>
            {GOALS.map((g) => (
              <Chip key={g} label={`${g}`} on={state.dailyGoal === g} onPress={() => void setDailyGoal(g).then(onChanged)} />
            ))}
          </View>
        </Row>
        <Row icon="home" label="Home shows">
          <View style={styles.chips}>
            <Chip label="Course" on={homeMode === 'course'} onPress={() => void setHomeMode('course').then(onChanged)} />
            <Chip label="Concert" on={homeMode === 'concert'} onPress={() => void setHomeMode('concert').then(onChanged)} />
          </View>
        </Row>
      </Group>

      <Group title="Reminders">
        <Row icon="calendar" label="Daily practice reminder">
          {remindersSupported() ? (
            <View style={[styles.chips, styles.wrapChips]}>
              <Chip label="Off" on={!state.reminder} onPress={() => void chooseReminder(null)} />
              {REMIND_AT.map((h) => (
                <Chip key={h} label={hourLabel(h)} on={state.reminder?.hour === h} onPress={() => void chooseReminder(h)} />
              ))}
            </View>
          ) : (
            <Text style={styles.note}>Reminders work in the phone app.</Text>
          )}
          {reminderNote && <Text style={styles.note}>{reminderNote}</Text>}
          {state.reminder && !reminderNote && (
            <Text style={styles.note}>Skipped on days you've already practised.</Text>
          )}
        </Row>
      </Group>

      <Group title="You">
        <LinkRow
          icon="clarinet"
          label="My clarinet"
          value={findInstrument(state.instrumentId).name}
          onPress={() => nav.navigate('ClarinetSelect', { next: 'back' })}
        />
        <LinkRow icon="spark" label="Hazel's closet" value={SKIN_BY_FUR[state.fur]?.name ?? 'Classic'} onPress={() => nav.navigate('Shop')} />
      </Group>

      <Group title="Finger camera">
        <LinkRow icon="camera" label="Set up the camera" onPress={() => nav.navigate('FingerCalibration')} />
        <ActionRow
          label={cameraCleared ? 'Camera starts fresh next time ✓' : confirm === 'camera' ? 'Tap again to forget' : 'Forget what the camera learned'}
          tone={confirm === 'camera' ? 'danger' : 'normal'}
          onPress={() => void forgetCamera()}
        />
      </Group>

      <Group title="Danger zone">
        <ActionRow
          label={confirm === 'reset' ? 'Tap again: erase everything' : 'Reset all progress'}
          tone="danger"
          onPress={() => void resetAll()}
        />
      </Group>

      <Text style={styles.about}>
        ClariBuddy {Constants.expoConfig?.version ?? ''}
        {'\n'}Bookshelf, collection and dock adapted from componentry.dev (MIT)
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
