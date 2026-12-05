import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { usePitchDetection } from '../audio/usePitchDetection';
import { readPitch, type NoteReading } from '../audio/tuning';

/** A gap this long means the player stopped. */
const SILENCE_MS = 400;

/**
 * The microphone, read as notes on the learner's clarinet. It listens while
 * the screen is in front; `reading` is null while nothing is being played.
 * `stop` lets the microphone go early, before another screen wants it.
 */
export function useTuner(transposition: number) {
  const [reading, setReading] = useState<NoteReading | null>(null);
  const [micError, setMicError] = useState(false);
  const heardAt = useRef(0);

  const onPitch = useCallback(
    ({ frequencyHz }: { frequencyHz: number }) => {
      heardAt.current = Date.now();
      setReading(readPitch(frequencyHz, transposition));
    },
    [transposition]
  );
  const { start, stop } = usePitchDetection(onPitch);

  useFocusEffect(
    useCallback(() => {
      setMicError(false);
      start().catch(() => setMicError(true));
      return () => {
        void stop().catch(() => {});
      };
    }, [start, stop])
  );

  useEffect(() => {
    const id = setInterval(() => {
      if (Date.now() - heardAt.current > SILENCE_MS) setReading((r) => (r ? null : r));
    }, 100);
    return () => clearInterval(id);
  }, []);

  return { reading, micError, stop };
}

/**
 * How long `ok` has held while a note sounds, in ms. It pauses while `ok`
 * lapses, starts over when the player stops, and when `key` changes.
 */
export function useHeldMs(sounding: boolean, ok: boolean, key: string = ''): number {
  // The count carries the key it was made under, so a new key reads 0 on
  // its very first render rather than one tick later.
  const [held, setHeld] = useState({ key, ms: 0 });
  const now = useRef({ sounding, ok, key });
  now.current = { sounding, ok, key };

  useEffect(() => {
    let last = Date.now();
    const id = setInterval(() => {
      const t = Date.now();
      const dt = t - last;
      last = t;
      const { sounding: s, ok: o, key: k } = now.current;
      setHeld((h) => {
        const ms = h.key === k ? h.ms : 0;
        const next = !s ? 0 : o ? ms + dt : ms;
        return next === h.ms && h.key === k ? h : { key: k, ms: next };
      });
    }, 100);
    return () => clearInterval(id);
  }, []);

  return held.key === key ? held.ms : 0;
}
