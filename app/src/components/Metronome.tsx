import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { HtmlView, type HtmlViewHandle } from './HtmlView';
import { METRONOME_PAGE_HTML } from '../audio/metronomePage';

export type AudioState = 'pending' | 'running' | 'blocked' | 'unavailable';

interface MetronomeProps {
  running: boolean;
  bpm: number;
  beatsPerBar: number;
  accent?: boolean;
  /** Fires as each click actually sounds, with the beat's index in the bar. */
  onBeat?: (beat: number, strong: boolean) => void;
  /**
   * Whether the audio context is really playing. iOS can refuse to start one
   * without a gesture inside the web view, and a metronome that is silently
   * silent is worse than one that says so.
   */
  onAudioState?: (state: AudioState) => void;
}

/**
 * Headless host for the metronome engine.
 *
 * Renders a zero-size WebView; everything visible is drawn by the caller from
 * the `onBeat` callback, so the metronome can appear as a whole screen or as
 * one line above a staff without the engine knowing the difference.
 */
export function Metronome({
  running,
  bpm,
  beatsPerBar,
  accent = true,
  onBeat,
  onAudioState,
}: MetronomeProps) {
  const webRef = useRef<HtmlViewHandle>(null);
  const [ready, setReady] = useState(false);
  const onBeatRef = useRef(onBeat);
  onBeatRef.current = onBeat;
  const onAudioStateRef = useRef(onAudioState);
  onAudioStateRef.current = onAudioState;

  const run = useCallback((js: string) => {
    webRef.current?.injectJavaScript(`${js}; true;`);
  }, []);

  useEffect(() => {
    if (!ready) return;
    run(`window.__metro.set(${JSON.stringify({ bpm, beatsPerBar, accent })})`);
  }, [ready, bpm, beatsPerBar, accent, run]);

  useEffect(() => {
    if (!ready) return;
    run(running ? 'window.__metro.start()' : 'window.__metro.stop()');
  }, [ready, running, run]);

  const handleMessage = useCallback((raw: string) => {
    try {
      const data = JSON.parse(raw) as {
        type: string;
        beat?: number;
        strong?: boolean;
        state?: string;
      };
      if (data.type === 'ready') setReady(true);
      else if (data.type === 'beat') onBeatRef.current?.(data.beat ?? 0, !!data.strong);
      else if (data.type === 'audio') {
        onAudioStateRef.current?.(
          data.state === 'running'
            ? 'running'
            : data.state === 'unavailable'
              ? 'unavailable'
              : 'blocked'
        );
      }
    } catch {
      // Not our protocol.
    }
  }, []);

  return (
    <View style={styles.host} pointerEvents="none">
      {/* Shared host: a WebView on device, an iframe on web. */}
      <HtmlView ref={webRef} html={METRONOME_PAGE_HTML} onMessage={handleMessage} style={styles.web} />
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', width: 1, height: 1, opacity: 0, top: -10, left: -10 },
  web: { width: 1, height: 1, backgroundColor: 'transparent' },
});
