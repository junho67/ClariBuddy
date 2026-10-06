import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { Text } from './ui/Text';
import { HtmlView, type HtmlViewHandle } from './HtmlView';
import { HAND_PAGE_HTML } from '../vision/handPage';
import {
  FingerTracker,
  type Calibration,
  type FingerReading,
  type FramePair,
} from '../vision/fingerModel';
import type { KeyId } from '../data/fingerings';
import { colors } from '../theme/theme';

export type CamStatus = 'loading' | 'ready' | 'error';

interface FingerCamProps {
  /** The fingering to grade against. Omit to only stream frames. */
  targetKeys?: KeyId[];
  calibration?: Calibration | null;
  /** Every graded frame. */
  onReading?: (reading: FingerReading) => void;
  /** Every raw frame — the calibration screen records these. */
  onFrame?: (frame: FramePair) => void;
  onStatus?: (status: CamStatus, message?: string) => void;
  style?: ViewStyle;
}

/**
 * Front camera with hand tracking. Grades each frame against `targetKeys`
 * using the player's calibration and paints the fingertips green / red.
 */
export function FingerCam({
  targetKeys,
  calibration,
  onReading,
  onFrame,
  onStatus,
  style,
}: FingerCamProps) {
  const pageRef = useRef<HtmlViewHandle>(null);
  const [status, setStatus] = useState<CamStatus>('loading');
  const [error, setError] = useState<string | null>(null);

  // One tracker for the camera's life: a calibration that changes while
  // playing (learning from play) is swapped in, keeping the smoothing.
  const hasCalibration = calibration !== null;
  const tracker = useMemo(
    () => (calibration ? new FingerTracker(calibration) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hasCalibration]
  );
  useEffect(() => {
    if (tracker && calibration) tracker.update(calibration);
  }, [tracker, calibration]);
  // A new note is a fresh start: don't carry the last note's smoothing over.
  const keySig = targetKeys?.join(',') ?? '';
  useEffect(() => tracker?.reset(), [tracker, keySig]);

  // Read through refs so the message handler never goes stale.
  const live = useRef({ targetKeys, tracker, onReading, onFrame, onStatus });
  live.current = { targetKeys, tracker, onReading, onFrame, onStatus };
  const lastMarks = useRef('');

  const handleMessage = (raw: string) => {
    let data: { type: string; state?: CamStatus; message?: string; L?: unknown; R?: unknown };
    try {
      data = JSON.parse(raw);
    } catch {
      return;
    }
    const cur = live.current;
    if (data.type === 'status' && data.state) {
      setStatus(data.state);
      setError(data.state === 'error' ? data.message ?? 'error' : null);
      cur.onStatus?.(data.state, data.message);
      return;
    }
    if (data.type !== 'frame') return;
    const frame = { L: data.L ?? null, R: data.R ?? null } as FramePair;
    cur.onFrame?.(frame);

    if (cur.tracker && cur.targetKeys) {
      const reading = cur.tracker.read(frame, cur.targetKeys);
      cur.onReading?.(reading);
      const marks = JSON.stringify(reading.verdicts);
      if (marks !== lastMarks.current) {
        lastMarks.current = marks;
        pageRef.current?.injectJavaScript(
          `window.__fingercam && window.__fingercam.setMarks(${marks}); true;`
        );
      }
    }
  };

  return (
    <View style={[styles.wrap, style]}>
      <HtmlView ref={pageRef} html={HAND_PAGE_HTML} onMessage={handleMessage} camera />
      {status === 'error' && (
        <View style={styles.errorBox} pointerEvents="none">
          <Text style={styles.errorText}>
            {error?.startsWith('camera')
              ? "Can't open the camera.\nCheck the camera permission."
              : "Couldn't start hand tracking.\nCheck your internet connection."}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    backgroundColor: colors.warmCard,
  },
  errorBox: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    backgroundColor: 'rgba(0,0,0,0.8)',
  },
  errorText: { color: colors.paper, fontSize: 13, textAlign: 'center', lineHeight: 19 },
});
