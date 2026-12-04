import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { currentStreak, loadLocalState, markReminderAsked, practicedToday, setReminder } from '../storage/localStore';
import { ALL_LESSONS } from '../data/courses';
import { SONGS, notesUsed } from '../data/library';
import { learnedNotes } from '../data/unlocks';
import { planReminders } from './reminderPlan';

/**
 * Daily practice reminders, as local notifications (no server).
 *
 * refreshReminders() replaces whatever is scheduled with a fresh week from
 * planReminders(), so call it whenever the picture changes: on launch, after
 * practicing (Home regaining focus), and when the setting changes. Web has no
 * local notifications, so everything here is a no-op there.
 */

const supported = Platform.OS === 'ios' || Platform.OS === 'android';
const CHANNEL = 'reminders';
let initialised = false;

/** Default reminder time, offered after the first finished run. */
export const DEFAULT_REMINDER = { hour: 19, minute: 0 };

async function init() {
  if (!supported || initialised) return;
  initialised = true;
  // While the app is open the learner is already here: no banner, just keep it
  // in Notification Centre.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: false,
      shouldShowList: true,
    }),
  });
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Practice reminders',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
}

export function remindersSupported(): boolean {
  return supported;
}

async function permitted(): Promise<boolean> {
  const p = await Notifications.getPermissionsAsync();
  return p.granted;
}

export async function refreshReminders(): Promise<void> {
  if (!supported) return;
  try {
    await init();
    await Notifications.cancelAllScheduledNotificationsAsync();
    const state = await loadLocalState();
    if (!state.reminder || !(await permitted())) return;

    const learned = learnedNotes(state.attempts);
    const nearSong = SONGS.map((s) => ({ title: s.title, missing: notesUsed(s).filter((n) => !learned.has(n)).length }))
      .filter((s) => s.missing >= 1 && s.missing <= 2)
      .sort((a, b) => a.missing - b.missing)[0] ?? null;
    const nextLesson = ALL_LESSONS.find((l) => !(state.attempts[l.id]?.tries ?? 0))?.title ?? null;

    const plan = planReminders({
      now: new Date(),
      hour: state.reminder.hour,
      minute: state.reminder.minute,
      streak: currentStreak(state),
      practicedToday: practicedToday(state),
      nextLesson,
      nearSong,
    });
    for (const r of plan) {
      await Notifications.scheduleNotificationAsync({
        content: { title: r.title, body: r.body, data: { kind: 'practice-reminder' } },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: r.at,
          ...(Platform.OS === 'android' ? { channelId: CHANNEL } : {}),
        },
      });
    }
  } catch {
    // A reminder that fails to schedule must never break the app.
  }
}

/**
 * Turns reminders on at a time, asking the system for permission first.
 * Returns false when the learner (or the system) says no.
 */
export async function enableReminders(hour: number, minute: number): Promise<boolean> {
  if (!supported) return false;
  await init();
  const asked = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: false, allowSound: true },
  });
  if (!asked.granted) {
    await markReminderAsked();
    return false;
  }
  await setReminder({ hour, minute });
  await refreshReminders();
  return true;
}

export async function disableReminders(): Promise<void> {
  await setReminder(null);
  if (supported) await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
}
