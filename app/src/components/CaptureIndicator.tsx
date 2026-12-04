import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './ui/Text';
import { Icon } from './ui/Icon';
import { useCaptureState } from '../audio/captureState';
import { useT } from '../i18n';

/**
 * Says when the microphone or camera is on.
 *
 * When capture starts, a line at the top says what is on and that it stays
 * on the device. After a moment it shrinks to a small green dot, which stays
 * for as long as anything is being captured, so the notice never sits on top
 * of the screen's own header.
 */
export function CaptureIndicator() {
  const { microphone, camera } = useCaptureState();
  const insets = useSafeAreaInsets();
  const t = useT();
  const on = microphone || camera;
  const what = microphone && camera ? 'both' : microphone ? 'mic' : camera ? 'cam' : 'none';
  const [open, setOpen] = useState(false);
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (what === 'none') return;
    setOpen(true);
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    const timer = setTimeout(() => {
      Animated.timing(fade, { toValue: 0, duration: 400, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() => setOpen(false));
    }, 2600);
    return () => clearTimeout(timer);
  }, [what, fade]);

  if (!on) return null;
  const label =
    what === 'both'
      ? t('Microphone and camera on. Analyzed on this device.')
      : what === 'mic'
        ? t('Microphone on. Analyzed on this device.')
        : t('Camera on. Analyzed on this device.');

  return (
    <View pointerEvents="none" accessibilityLiveRegion="polite" accessibilityLabel={label} style={[styles.wrap, { top: insets.top + 2 }]}>
      {open ? (
        <Animated.View style={[styles.pill, { opacity: fade }]}>
          <Icon name={camera && !microphone ? 'camera' : 'mic'} size={13} color="#FFFFFF" weight={2.2} />
          <Text style={styles.text}>{label}</Text>
        </Animated.View>
      ) : (
        <View style={styles.dot} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12, zIndex: 10000, alignItems: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 28, borderRadius: 14, backgroundColor: '#1F5A3D' },
  text: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  dot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: '#3DD68C' },
});
