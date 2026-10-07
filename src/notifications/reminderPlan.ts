/**
 * What the practice reminders say, and when.
 *
 * Local notifications are scheduled ahead, so this plans the next week on
 * the assumption that the learner won't open the app again; every time they
 * do, the plan is thrown away and made afresh. That gives the Duolingo shape:
 *  - a day already practised gets no reminder;
 *  - the day a streak is about to break gets the urgent one;
 *  - after a missed day, a gentle "start again";
 *  - then Hazel misses you for a few days, asks less and less, and stops,
 *    so lapsed learners aren't nagged forever.
 */

export interface ReminderInput {
  now: Date;
  hour: number;
  minute: number;
  /** Current streak, counting today if practised. */
  streak: number;
  practicedToday: boolean;
  /** The next lesson in the course, for "Next up: …". */
  nextLesson: string | null;
  /** A song one or two notes from unlocking. */
  nearSong: { title: string; missing: number } | null;
}

export interface PlannedReminder {
  at: Date;
  title: string;
  body: string;
}

/** Days ahead to remind on; the gaps widen so it backs off. */
const DAYS = [0, 1, 2, 3, 5, 7];

/** Same message on the same day, different ones across days. */
function pick<T>(options: T[], day: Date): T {
  const n = day.getFullYear() * 400 + day.getMonth() * 32 + day.getDate();
  return options[n % options.length];
}

function atTime(base: Date, daysAhead: number, hour: number, minute: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + daysAhead, hour, minute, 0, 0);
}

export function planReminders(input: ReminderInput): PlannedReminder[] {
  const { now, hour, minute, streak, practicedToday, nextLesson, nearSong } = input;
  const out: PlannedReminder[] = [];

  // The first day the learner would have to practise to keep the streak.
  const riskDay = practicedToday ? 1 : 0;

  for (const d of DAYS) {
    const at = atTime(now, d, hour, minute);
    if (at.getTime() <= now.getTime() + 60_000) continue; // past, or about to be
    if (d === 0 && practicedToday) continue;

    const missedDays = d - riskDay; // days skipped so far, if they stay away
    let title: string;
    let body: string;

    if (streak > 0 && d === riskDay) {
      // The streak breaks tonight unless they play.
      title = pick([`🔥 Keep your ${streak}-day streak!`, `🔥 ${streak} days in a row — don't stop now`, `⏳ Your ${streak}-day streak ends tonight`], at);
      body = pick(['Three minutes is enough. Hazel has your clarinet ready 🐿️', 'One quick song keeps it alive 🎵', 'Hazel is guarding your streak — come help! 🐿️'], at);
    } else if (missedDays <= 0) {
      // No streak on the line: something to look forward to instead.
      if (nearSong) {
        title = `👀 ${nearSong.missing} note${nearSong.missing > 1 ? 's' : ''} from a new song`;
        body = `Learn ${nearSong.missing > 1 ? 'them' : 'it'} and "${nearSong.title}" is yours to play.`;
      } else if (nextLesson) {
        title = pick(['🎵 Time to play!', '🐿️ Hazel is ready when you are', '🎶 Practice time'], at);
        body = `Next up: ${nextLesson}. Just a few minutes.`;
      } else {
        title = pick(['🎵 Time to play!', '🐿️ Hazel is ready when you are'], at);
        body = 'A few minutes of clarinet today?';
      }
    } else if (missedDays === 1) {
      title = streak > 0 ? '🧊 Your streak froze' : '🎵 Fresh start today?';
      body = 'Start a new one today — Hazel will count from 1 with you.';
    } else if (missedDays <= 3) {
      title = pick(['🥺 Hazel misses you', '🎷 Your clarinet is getting lonely', '🐿️ Hazel keeps practising alone…'], at);
      body = pick(['Come back for just one song?', 'Even 3 minutes helps your fingers remember.', 'Your notes are still here waiting.'], at);
    } else if (missedDays <= 5) {
      title = '🎵 Just 3 minutes?';
      body = 'Pick any song you know — your fingers will thank you.';
    } else {
      // The last, quietest one; after this the plan stops.
      title = '💛 Whenever you’re ready';
      body = 'Hazel will be here with your songs. No pressure.';
    }

    out.push({ at, title, body });
  }
  return out;
}
