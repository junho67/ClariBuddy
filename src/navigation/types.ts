import type { ScoreEvent } from '../data/repertoire';

export type ExperienceLevel = 'beginner' | 'experienced';

export type RootStackParamList = {
  Onboarding: undefined;
  LevelCheck: undefined;
  /** `back`: changing it later from Settings, so return there. */
  ClarinetSelect: { next: 'LevelCheck' | 'Home' | 'back' };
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
  /** One imported score: fix its notes, then practise it in sections. */
  MyScore: { scoreId: string };
  /** Live room of everyone practising right now. */
  PracticeRoom: undefined;
  /** A concert piece and its learning path. */
  Piece: { pieceId: string };
  /** Fingering reference and the 3D instrument. */
  InstrumentCourse: undefined;
  Metronome: undefined;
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
    /** Set when the run was an imported score; Continue goes back to it. */
    scoreId?: string;
    /** The section of that score just played, so Result can restart it or go on. */
    scoreSection?: number;
  };
};
