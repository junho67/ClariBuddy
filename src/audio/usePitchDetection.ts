import { useCallback, useEffect, useRef } from 'react';
import { useAudioRecorder } from '@siteed/audio-studio';
import { PitchDetector } from 'pitchy';

const SAMPLE_RATE = 16000;
// ~128ms window at 16kHz — long enough to resolve clarinet chalumeau
// fundamentals (~150-500Hz) with pitchy's autocorrelation method, short
// enough to still feel responsive.
const ANALYSIS_WINDOW = 2048;
const STREAM_INTERVAL_MS = 100;
// Below this, pitchy is telling us the signal is noise, not a clear tone.
const MIN_CLARITY = 0.85;

export interface PitchReading {
  frequencyHz: number;
  clarity: number;
}

/**
 * Streams raw mic PCM via @siteed/audio-studio and runs it through pitchy's
 * McLeod Pitch Method to get a live fundamental frequency estimate.
 *
 * This is a first-pass implementation per PRD 5.3 — accuracy in the
 * clarinet's lower register (strong harmonics can confuse f0 detection)
 * still needs to be validated against a real instrument before this is
 * trusted for scoring.
 */
export function usePitchDetection(onPitch: (reading: PitchReading) => void) {
  const { startRecording, stopRecording, isRecording } = useAudioRecorder();
  const detectorRef = useRef(PitchDetector.forFloat32Array(ANALYSIS_WINDOW));
  const bufferRef = useRef(new Float32Array(ANALYSIS_WINDOW));
  const onPitchRef = useRef(onPitch);
  onPitchRef.current = onPitch;

  const pushSamples = useCallback((incoming: Float32Array) => {
    const buf = bufferRef.current;
    if (incoming.length >= ANALYSIS_WINDOW) {
      buf.set(incoming.subarray(incoming.length - ANALYSIS_WINDOW));
    } else {
      buf.copyWithin(0, incoming.length);
      buf.set(incoming, ANALYSIS_WINDOW - incoming.length);
    }

    const [frequencyHz, clarity] = detectorRef.current.findPitch(buf, SAMPLE_RATE);
    if (clarity >= MIN_CLARITY && frequencyHz > 0) {
      onPitchRef.current({ frequencyHz, clarity });
    }
  }, []);

  const start = useCallback(async () => {
    bufferRef.current.fill(0);
    await startRecording({
      sampleRate: SAMPLE_RATE,
      channels: 1,
      encoding: 'pcm_32bit',
      streamFormat: 'float32',
      interval: STREAM_INTERVAL_MS,
      onAudioStream: async (event) => {
        if (event.streamFormat !== 'float32') return;
        pushSamples(event.data);
      },
    });
  }, [startRecording, pushSamples]);

  const stop = useCallback(async () => {
    if (isRecording) {
      await stopRecording();
    }
  }, [isRecording, stopRecording]);

  useEffect(
    () => () => {
      void stop();
    },
    [stop]
  );

  return { start, stop, isRecording };
}
