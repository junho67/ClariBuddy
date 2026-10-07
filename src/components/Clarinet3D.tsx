import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View, ViewStyle } from 'react-native';
import { HtmlView, type HtmlViewHandle } from './HtmlView';
import { CLARINET_PAGE_HTML } from '../three/clarinetPage';
import type { KeyId } from '../data/fingerings';
import { Text } from './ui/Text';
import { Icon } from './ui/Icon';
import { colors, space } from '../theme/theme';

/** How the camera frames the instrument. */
/**
 * 'keys' fits every key, register key down to the little-finger levers, into
 * the part of the view left uncovered by `viewInsets`.
 */
export type Framing = 'full' | 'upper' | 'hero' | 'assembly' | 'keys' | 'mouthpiece' | 'cork';

interface Clarinet3DProps {
  /** Tone holes to light up — normally the current note's fingering. */
  activeKeys?: KeyId[];
  /** A short looping demonstration in place of the instrument: 'cork' greases a tenon. */
  demo?: 'cork' | null;
  framing?: Framing;
  /** Drag to spin the instrument. Disable so a parent list can scroll over it. */
  interactive?: boolean;
  autoRotate?: boolean;
  /** -1 keeps the instrument assembled; 0-6 walks the assembly tutorial. */
  assemblyStep?: number;
  /** Draw hands gripping the instrument, fingers pressing the active keys. */
  showHands?: boolean;
  /** Relative size, used by the instrument picker to compare models. */
  modelScale?: number;
  /** Development aid: labels every key, its anchor and each finger's target. */
  debugKeys?: boolean;
  /** Pixels of this view covered by the host screen's own panels. */
  viewInsets?: { top: number; bottom: number };
  style?: ViewStyle;
  onReady?: () => void;
  onError?: (message: string) => void;
}

/**
 * Real-time 3D clarinet.
 *
 * The scene runs inside a WebView rather than expo-gl: on the iOS 26 simulator
 * expo-gl's OpenGL ES surface never presents a frame (Apple deprecated GL ES),
 * while WKWebView gives a fully working WebGL2 context. The page is
 * self-contained — three.js and the scene are inlined — so there is no network
 * dependency at runtime.
 */
export function Clarinet3D({
  activeKeys = [],
  demo = null,
  framing = 'full',
  interactive = true,
  autoRotate = true,
  assemblyStep = -1,
  showHands = false,
  modelScale = 1,
  debugKeys = false,
  viewInsets,
  style,
  onReady,
  onError,
}: Clarinet3DProps) {
  const webRef = useRef<HtmlViewHandle>(null);
  const [ready, setReady] = useState(false);
  /** The learner has turned the model at least once, so the hint can go. */
  const [dragged, setDragged] = useState(false);
  /** Width of the view, so the hint can shrink to fit a narrow one. */
  const [viewW, setViewW] = useState(0);
  // The page carries an inlined three.js build, so fade it in rather than
  // letting a blank rectangle pop.
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!ready) return;
    Animated.timing(fade, {
      toValue: 1,
      duration: 420,
      useNativeDriver: true,
    }).start();
  }, [ready, fade]);

  /** Runs a snippet in the page; no-ops until the scene has booted. */
  const run = useCallback(
    (js: string) => {
      if (!ready) return;
      webRef.current?.injectJavaScript(`${js} true;`);
    },
    [ready]
  );

  // Serialised so a new array with the same contents doesn't re-push.
  const keySignature = activeKeys.join(',');
  useEffect(() => {
    run(`window.__clarinet && window.__clarinet.setActiveKeys(${JSON.stringify(activeKeys)});`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keySignature, run]);

  useEffect(() => {
    run(`window.__clarinet && window.__clarinet.setFraming(${JSON.stringify(framing)});`);
  }, [framing, run]);

  useEffect(() => {
    run(`window.__clarinet && window.__clarinet.setAutoRotate(${autoRotate});`);
  }, [autoRotate, run]);

  useEffect(() => {
    run(`window.__clarinet && window.__clarinet.setAssemblyStep(${assemblyStep});`);
  }, [assemblyStep, run]);

  useEffect(() => {
    run(`window.__clarinet && window.__clarinet.setHands(${showHands});`);
  }, [showHands, run]);

  useEffect(() => {
    run(`window.__clarinet && window.__clarinet.setDemo(${JSON.stringify(demo)});`);
  }, [demo, run]);

  useEffect(() => {
    run(`window.__clarinet && window.__clarinet.setModelScale(${modelScale});`);
  }, [modelScale, run]);

  useEffect(() => {
    run(`window.__clarinet && window.__clarinet.setDebug(${debugKeys});`);
  }, [debugKeys, run]);

  const insetTop = Math.round(viewInsets?.top ?? 0);
  const insetBottom = Math.round(viewInsets?.bottom ?? 0);
  useEffect(() => {
    run(`window.__clarinet && window.__clarinet.setViewInsets(${insetTop}, ${insetBottom});`);
  }, [insetTop, insetBottom, run]);

  const handleMessage = useCallback(
    (raw: string) => {
      try {
        const data = JSON.parse(raw) as { type: string; message?: string };
        if (data.type === 'drag') {
          setDragged(true);
        } else if (data.type === 'ready') {
          setReady(true);
          onReady?.();
        } else if (data.type === 'error') {
          onError?.(data.message ?? 'unknown scene error');
        }
      } catch {
        // Ignore anything that isn't our JSON protocol.
      }
    },
    [onError, onReady]
  );

  return (
    <Animated.View
      style={[styles.wrap, style, { opacity: fade }]}
      onLayout={(e) => setViewW(e.nativeEvent.layout.width)}
      pointerEvents={interactive ? 'auto' : 'none'}
    >
      <HtmlView ref={webRef} html={CLARINET_PAGE_HTML} onMessage={handleMessage} onError={onError} />
      {interactive && ready && viewW > 0 && (
        <DragHint
          dismissed={dragged}
          bottom={insetBottom + space(6)}
          size={viewW < 240 ? 'icon' : viewW < 330 ? 'compact' : 'full'}
        />
      )}
    </Animated.View>
  );
}

/**
 * "Drag to rotate", floated over the model each time it appears: a glass pill
 * with a hand swaying side to side. It eases in once the scene is up and
 * melts away slowly on the first drag, so it never has to be closed.
 */
export function DragHint({
  dismissed,
  bottom,
  size,
  title = 'DRAG TO ROTATE',
  sub = 'See it from every side',
}: {
  dismissed: boolean;
  bottom: number;
  /** 'full' with a second line, 'compact' one line, 'icon' just the badge for a narrow view. */
  size: 'full' | 'compact' | 'icon';
  title?: string;
  sub?: string;
}) {
  const show = useRef(new Animated.Value(0)).current;
  const sway = useRef(new Animated.Value(0)).current;
  const [gone, setGone] = useState(false);

  useEffect(() => {
    Animated.timing(show, {
      toValue: 1,
      duration: 700,
      delay: 500,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(sway, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(sway, { toValue: -1, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [show, sway]);

  useEffect(() => {
    if (!dismissed) return;
    show.stopAnimation();
    Animated.timing(show, {
      toValue: 2,
      // Lingers a beat, then melts away: no snap.
      duration: 2000,
      easing: Easing.inOut(Easing.sin),
      useNativeDriver: true,
    }).start(() => setGone(true));
  }, [dismissed, show]);

  if (gone) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.hint,
        size === 'compact' && styles.hintCompact,
        size === 'icon' && styles.hintIcon,
        {
          bottom,
          opacity: show.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] }),
          transform: [
            { translateY: show.interpolate({ inputRange: [0, 1, 2], outputRange: [12, 0, -10] }) },
            { scale: show.interpolate({ inputRange: [0, 1, 2], outputRange: [0.92, 1, 0.97] }) },
          ],
        },
      ]}
    >
      <View style={styles.hintBadge}>
        <Text style={styles.hintArrow}>‹</Text>
        <Animated.View
          style={{
            transform: [
              { translateX: sway.interpolate({ inputRange: [-1, 1], outputRange: [-5, 5] }) },
              { rotate: sway.interpolate({ inputRange: [-1, 1], outputRange: ['-12deg', '12deg'] }) },
            ],
          }}
        >
          <Icon name="hand" size={22} color={colors.onAccent} weight={2} />
        </Animated.View>
        <Text style={styles.hintArrow}>›</Text>
      </View>
      {size !== 'icon' && (
        <View style={{ gap: 2 }}>
          <Text style={styles.hintText}>{title}</Text>
          {size === 'full' && <Text style={styles.hintSub}>{sub}</Text>}
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
  },
  hint: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    paddingLeft: space(2),
    paddingRight: space(6),
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(17,19,23,0.82)',
    borderWidth: 1,
    borderColor: 'rgba(255,210,63,0.28)',
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  hintCompact: { height: 52, paddingRight: space(4), gap: space(2) },
  hintIcon: { height: 52, paddingRight: space(2) },
  hintBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 44,
    paddingHorizontal: space(2),
    borderRadius: 22,
    backgroundColor: colors.accent,
  },
  hintArrow: { fontSize: 18, lineHeight: 20, fontWeight: '800', color: 'rgba(17,17,17,0.55)', marginTop: -2 },
  hintText: { fontSize: 13, fontWeight: '800', letterSpacing: 1.8, color: colors.textHi },
  hintSub: { fontSize: 12, fontWeight: '600', color: colors.textMid },
});
