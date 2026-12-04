import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { HtmlView, type HtmlViewHandle } from './HtmlView';
import { Icon } from './ui/Icon';
import { PlainText as Text } from './ui/Text';
import { colors, DISPLAY, space } from '../theme/theme';

/**
 * The "done" chime: two bright bell tones a fifth apart, the way a store
 * download finishes. Synthesised, so there is no sound file to license.
 */
const CHIME_JS = `
(function () {
  if (window.__chime) return;
  var ctx = null;
  window.__chime = function () {
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    if (!ctx) ctx = new C();
    if (ctx.state === 'suspended') ctx.resume();
    var now = ctx.currentTime + 0.02;
    var out = ctx.createGain(); out.gain.value = 0.55; out.connect(ctx.destination);
    [[1318.5, 0], [1975.5, 0.09]].forEach(function (n) {
      [1, 2.76].forEach(function (ratio, k) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = n[0] * ratio;
        var t = now + n[1], peak = k ? 0.08 : 0.5;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + (k ? 0.25 : 0.9));
        o.connect(g); g.connect(out); o.start(t); o.stop(t + 1);
      });
    });
  };
})();`;
const CHIME_PAGE = `<!doctype html><html><head><meta charset="utf-8"></head><body><script>${CHIME_JS}</script></body></html>`;

export interface ClaimCelebrationHandle {
  /** Plays the chime and the check. Call it inside the tap, so browsers allow the sound. */
  play: () => void;
}

/**
 * A full-screen check that pops in the middle of the page, with a ring that
 * spreads out behind it and a chime. Mount it while the claim is on offer:
 * on device the chime plays from a tiny hidden WebView that has to be loaded
 * before the tap.
 */
export function ClaimCelebration({ ref, title, onDone }: { ref?: React.Ref<ClaimCelebrationHandle>; title: string; onDone?: () => void }) {
  const page = useRef<HtmlViewHandle>(null);
  const [shown, setShown] = useState(false);
  const scrim = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(0)).current;
  const ring = useRef(new Animated.Value(0)).current;
  const tick = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (Platform.OS === 'web') new Function(CHIME_JS)();
  }, []);

  useImperativeHandle(ref, () => ({
    play: () => {
      if (Platform.OS === 'web') (window as unknown as { __chime?: () => void }).__chime?.();
      else page.current?.injectJavaScript('window.__chime && window.__chime(); true;');
      [scrim, pop, ring, tick].forEach((v) => v.setValue(0));
      setShown(true);
      Animated.sequence([
        Animated.parallel([
          Animated.timing(scrim, { toValue: 1, duration: 180, useNativeDriver: true }),
          Animated.spring(pop, { toValue: 1, friction: 5, tension: 140, useNativeDriver: true }),
          Animated.timing(ring, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
          Animated.timing(tick, { toValue: 1, duration: 260, delay: 120, easing: Easing.out(Easing.back(2)), useNativeDriver: true }),
        ]),
        Animated.delay(900),
        Animated.timing(scrim, { toValue: 0, duration: 260, useNativeDriver: true }),
      ]).start(() => {
        setShown(false);
        onDone?.();
      });
    },
  }));

  return (
    <>
      {Platform.OS !== 'web' && (
        <View style={styles.hidden} pointerEvents="none">
          <HtmlView ref={page} html={CHIME_PAGE} onMessage={() => {}} />
        </View>
      )}
      {shown && (
        <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, { opacity: scrim }]} pointerEvents="auto" accessibilityLiveRegion="assertive">
          <View style={styles.center}>
            <Animated.View
              style={[
                styles.ring,
                { opacity: ring.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.7, 0] }), transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.6, 2.1] }) }] },
              ]}
            />
            <Animated.View style={[styles.disc, { transform: [{ scale: pop }] }]}>
              <Animated.View style={{ opacity: tick, transform: [{ scale: tick.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }] }}>
                <Icon name="check" size={76} color="#fff" weight={4} />
              </Animated.View>
            </Animated.View>
          </View>
          <Animated.View style={{ opacity: tick, transform: [{ translateY: tick.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>
            <Text style={styles.title}>{title}</Text>
          </Animated.View>
        </Animated.View>
      )}
    </>
  );
}

const DISC = 150;
const styles = StyleSheet.create({
  hidden: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  scrim: { backgroundColor: 'rgba(0,0,0,0.72)', alignItems: 'center', justifyContent: 'center', gap: space(6), zIndex: 100 },
  center: { width: DISC, height: DISC, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: DISC, height: DISC, borderRadius: DISC / 2, borderWidth: 6, borderColor: colors.success },
  disc: {
    width: DISC,
    height: DISC,
    borderRadius: DISC / 2,
    backgroundColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.success,
    shadowOpacity: 0.6,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 0 },
  },
  title: { fontFamily: DISPLAY, fontSize: 28, fontWeight: '800', color: colors.textHi, textAlign: 'center' },
});
