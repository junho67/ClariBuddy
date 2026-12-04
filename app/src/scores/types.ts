/**
 * What a score file reduces to before it becomes clarinet music.
 *
 * Both readers (MusicXML, MIDI) produce parts of these; everything after —
 * transposing for the instrument, fitting the range, naming the pitches — is
 * shared and lives in convert.ts.
 */
export interface RawEvent {
  /**
   * The pitch as the file spells it, as a MIDI number; null for a rest. For a
   * transposing part in MusicXML this is the *written* pitch.
   */
  fileMidi: number | null;
  /** The pitch that actually sounds, as a MIDI number; null for a rest. */
  soundingMidi: number | null;
  /** Length in quarter-note beats. */
  beats: number;
  /** Zero-based bar this event starts in. */
  bar: number;
}

export interface RawPart {
  id: string;
  name: string;
  /**
   * True when the file says outright that this part is written for a B♭
   * instrument (a MusicXML <transpose> of a major second down).
   */
  bbTransposed: boolean;
  events: RawEvent[];
}

export interface RawScore {
  title: string | null;
  composer: string | null;
  /** Quarter notes per minute, when the file gives one. */
  tempo: number | null;
  parts: RawPart[];
}

export class ScoreImportError extends Error {}
