import React, { useEffect, useImperativeHandle, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { HtmlView, type HtmlViewHandle } from './HtmlView';
import { SYNTH_JS, SYNTH_PAGE_HTML } from '../audio/melodySynth';
import { FINGERING_BY_NOTE } from '../data/fingerings';

export interface MelodyEvent {
  pitch: string | null;
  beats: number;
}

export interface MelodyPlayerHandle {
  play: (events: MelodyEvent[], bpm: number) => void;
  stop: () => void;
}

const toSynth = (events: MelodyEvent[]) =>
  events.map((e) => ({ midi: e.pitch ? FINGERING_BY_NOTE[e.pitch]?.writtenMidi ?? null : null, beats: e.beats }));

type SynthWindow = Window & {
  __synth?: { play: (ev: unknown, bpm: number) => boolean; stop: () => void };
  __synthNote?: (i: number) => void;
};

/**
 * Plays a melody. Renders nothing on web (the synth runs in the page, right
 * inside the tap that started it, which browsers require for sound) and a
 * zero-size WebView on device.
 */
export function MelodyPlayer({
  ref,
  onNote,
}: {
  ref?: React.Ref<MelodyPlayerHandle>;
  /** Index of the event now sounding; -1 when it ends. */
  onNote?: (i: number) => void;
}) {
  const pageRef = useRef<HtmlViewHandle>(null);
  const onNoteRef = useRef(onNote);
  onNoteRef.current = onNote;

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const w = window as SynthWindow;
    if (!w.__synth) new Function(SYNTH_JS)();
    w.__synthNote = (i) => onNoteRef.current?.(i);
    return () => {
      w.__synth?.stop();
      w.__synthNote = undefined;
    };
  }, []);

  useImperativeHandle(ref, () => ({
    play: (events, bpm) => {
      if (Platform.OS === 'web') {
        (window as SynthWindow).__synth?.play(toSynth(events), bpm);
      } else {
        pageRef.current?.injectJavaScript(`window.__synth.play(${JSON.stringify(toSynth(events))}, ${bpm}); true;`);
      }
    },
    stop: () => {
      if (Platform.OS === 'web') (window as SynthWindow).__synth?.stop();
      else pageRef.current?.injectJavaScript('window.__synth.stop(); true;');
    },
  }));

  if (Platform.OS === 'web') return null;
  return (
    <View style={styles.hidden} pointerEvents="none">
      <HtmlView
        ref={pageRef}
        html={SYNTH_PAGE_HTML}
        onMessage={(raw) => {
          try {
            const d = JSON.parse(raw) as { type: string; i?: number };
            if (d.type === 'note') onNoteRef.current?.(d.i ?? -1);
          } catch {}
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: { position: 'absolute', width: 1, height: 1, opacity: 0 },
});
