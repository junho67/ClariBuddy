import type { ScoreEvent } from '../data/repertoire';

/** The learner's level. It picks the course path on Home and the songs that are open. */
export type ExperienceLevel = 'beginner' | 'intermediate' | 'pro';

export type RootStackParamList = {
  /** First launch: pick the language. */
  Welcome: undefined;
  /** Which school, and verifying it by school email. First launch, or `from: 'settings'`. */
  School: { from?: 'settings' } | undefined;
  Onboarding: undefined;
  /** `back`: retaking it from Settings. */
  LevelCheck: { next?: 'back' } | undefined;
  /** `back`: changing it later from Settings, so return there. */
  ClarinetSelect: { next: 'LevelCheck' | 'Home' | 'back' };
  /** ClariBuddy Plus: what it unlocks, and the plans. `from` names what the learner tapped. */
  Paywall: { from?: 'songs' | 'tutoring' | 'settings' | 'path'; tuneId?: string } | undefined;
  /** Saved ways to pay. With `pick`, choosing one returns to the screen that asked. */
  PaymentMethods: { pick?: boolean } | undefined;
  /** Book a 1:1 lesson. */
  Tutoring: undefined;
  /** App language. */
  Language: undefined;
  Home: { level: ExperienceLevel };
  /** Tabs inside Home; listed so navigate() is typed from anywhere. */
  HomeTab: undefined;
  Plan: undefined;
  Bank: undefined;
  Library: undefined;
  Analytics: undefined;
  /** The full course contents, unit by unit. */
  Syllabus: undefined;
  PlanSetup: undefined;
  Guide: { guideId: string };
  SongDetail: { songId: string };
  /** Pick a MusicXML / MIDI file and turn it into a practice score. */
  ImportScore: undefined;
  /** Finished songs, surfed as a 3D track of cards. */
  Collection: undefined;
  /** Hazel's closet: furs bought with XP. */
  Shop: undefined;
  /** One imported score: fix its notes, then practice it in sections. */
  MyScore: { scoreId: string };
  /** Optional account: log in or sign up to back progress up. */
  Privacy: undefined;
  Support: { topic?: 'ai' } | undefined;
  Credits: undefined;
  AccountManage: undefined;
  /** The teacher's sign-in and lesson admin (requests, blocked times, installs). */
  Admin: undefined;
  /** One account, opened from the admin's account list. */
  AdminUser: { id: string };
  /** `onboarding`: the last step of first-run setup, where "Not now" goes on to Home. */
  Account: { mode?: 'signin' | 'signup' | 'recover'; onboarding?: boolean } | undefined;
  /** Live room of everyone practicing right now. */
  PracticeRoom: undefined;
  /** A concert piece and its learning path. */
  Piece: { pieceId: string };
  /** Fingering reference and the 3D instrument. */
  InstrumentCourse: undefined;
  Metronome: undefined;
  /** A tuner for the learner's clarinet. */
  Tuner: undefined;
  /** First play of the day: tune, a few short drills, then ready. `drillId` is what Start practicing opens after. */
  WarmUp: { drillId?: string } | undefined;
  /** Sustained-note measurement; opened for the tone drills. */
  LongTone: { drillId?: string; note?: string } | undefined;
  Assembly: undefined;
  /** Teaches the finger camera this player's hands. */
  FingerCalibration: undefined;
  Coach: undefined;
  /** A course lesson, a bank drill, a checkpoint, or a library song. */
  Practice: {
    lessonId?: string;
    songId?: string;
    drillId?: string;
    checkpointId?: string;
    /** A step of a concert piece (see data/repertoire). */
    pieceId?: string;
    stepId?: string;
    /** A run of an imported score, or of one section of it. */
    imported?: {
      scoreId: string;
      /** Attempt key; see scores/sections.ts. */
      key: string;
      /** Which section this run is; absent for the whole score. */
      section?: number;
      title: string;
      subtitle: string;
      events: ScoreEvent[];
    };
  };
  Result: {
    /** The attempt key: lesson, drill or checkpoint id. */
    lessonId: string;
    correctCount: number;
    totalCount: number;
    mistakeCount: number;
    elapsedMs: number;
    /** Written pitches this run was the first to reach. */
    newNotes?: string[];
    /** Song ids this run made playable. */
    newSongs?: string[];
    /** Index into OUTFIT_STEPS when this run finished a unit and Hazel earned something. */
    newOutfit?: number;
    /** Set when the run was a step of a concert piece. */
    pieceId?: string;
    stepId?: string;
    /** The level this run promoted the learner to, when it finished a whole course. */
    newLevel?: ExperienceLevel;
    /** Set when the run was an imported score; Continue goes back to it. */
    scoreId?: string;
    /** The section of that score just played, so Result can restart it or go on. */
    scoreSection?: number;
  };
};
