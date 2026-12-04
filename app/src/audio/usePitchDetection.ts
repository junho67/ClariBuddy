import { useCallback, useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { useAudioRecorder } from '@siteed/audio-studio';
import {useFocusEffect} from '@react-navigation/native';
import {setCapture} from './captureState';
import { PitchDetector } from 'pitchy';

const SAMPLE_RATE = 16000;
// ~128ms window at 16kHz — long enough to resolve clarinet chalumeau
// fundamentals (~150-500Hz) with pitchy's autocorrelation method, short
// enough to still feel responsive.
const ANALYSIS_WINDOW = 2048;
const STREAM_INTERVAL_MS = 100;
// Below this, pitchy is telling us the signal is noise, not a clear tone.
const MIN_CLARITY = 0.85;

// On web, audio-studio asks the browser for a mic with noise suppression,
// echo cancellation and auto gain all on, with no way to opt out. Those are
// voice-call filters: noise suppression in particular treats a held tone as
// background hum and fades it out. Strip them for every mic request.
if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.mediaDevices) {
  const media = navigator.mediaDevices;
  const getUserMedia = media.getUserMedia.bind(media);
  media.getUserMedia = (constraints) => {
    const audio = constraints?.audio;
    if (!audio) return getUserMedia(constraints);
    return getUserMedia({
      ...constraints,
      audio: {
        ...(typeof audio === 'object' ? audio : {}),
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
  };
}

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
  const captureOwner=useRef(Symbol('pitch-microphone'));
  useEffect(()=>{setCapture('microphone',captureOwner.current,isRecording);return()=>setCapture('microphone',captureOwner.current,false);},[isRecording]);
  const recorder=useRef({startRecording,stopRecording});recorder.current={startRecording,stopRecording};
  const recording=useRef(isRecording);const starting=useRef(false);const captureGeneration=useRef(0);
  useEffect(()=>{recording.current=isRecording;},[isRecording]);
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
    if(recording.current||starting.current)return;
    if(AppState.currentState==='background'||AppState.currentState==='inactive')throw Error('Open the app to start the microphone.');
    const generation=++captureGeneration.current;starting.current=true;recording.current=true;bufferRef.current.fill(0);
    try{await recorder.current.startRecording({
      output:{primary:{enabled:false},compressed:{enabled:false}},
      sampleRate: SAMPLE_RATE,
      channels: 1,
      // Must stay 16-bit: the native float32 stream (iOS and Android alike)
      // decodes the recorded bytes as Int16, so 32-bit PCM comes out as noise
      // and pitchy never reaches MIN_CLARITY.
      encoding: 'pcm_16bit',
      streamFormat: 'float32',
      interval: STREAM_INTERVAL_MS,
      onAudioStream: async (event) => {
        // Native tags float32 chunks with streamFormat; web sends the same
        // resampled Float32Array but leaves the tag off, so go by the data.
        if (!(event.data instanceof Float32Array)) return;
        pushSamples(event.data);
      },
    });
    if(generation!==captureGeneration.current||String(AppState.currentState)==='background'||String(AppState.currentState)==='inactive'){recording.current=false;await recorder.current.stopRecording();}
    }catch(e){recording.current=false;throw e;}finally{starting.current=false;}
  }, [pushSamples]);

  const stop=useCallback(async()=>{
    captureGeneration.current++;if(!recording.current)return;recording.current=false;await recorder.current.stopRecording();
  },[]);
  useEffect(()=>{
    const subscription=AppState.addEventListener('change',state=>{if(state!=='active')void stop().catch(()=>{});});
    return()=>{subscription.remove();void stop().catch(()=>{});};
  },[stop]);

  useFocusEffect(useCallback(()=>()=>{void stop().catch(()=>{});},[stop]));
  return { start, stop, isRecording };
}
