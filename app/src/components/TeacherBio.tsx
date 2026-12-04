import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Pressable, StyleSheet, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useEvent, useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import Svg, { Path } from 'react-native-svg';
import { Text } from './ui/Text';
import { Icon } from './ui/Icon';
import { TEACHER } from '../data/teacher';
import { useT } from '../i18n';
import { colors, radius, space, DISPLAY } from '../theme/theme';

/**
 * Who teaches the 1:1 lessons, at the top of the booking page.
 *
 * Laid out like a performer's programme note: the name large, then the
 * photos and a performance clip side by side, then the credentials as a
 * plain list. No badges or scores that the bio does not actually claim.
 */
export function TeacherBio() {
  const t = useT();
  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text style={styles.meet}>{t('Meet')}</Text>
        <Text style={styles.name}>{TEACHER.name}</Text>
        <Text style={styles.role}>{t(TEACHER.role)}</Text>
      </View>

      <View style={styles.media}>
        <View style={[styles.frame, styles.photoFrame]} accessibilityRole="image" accessibilityLabel={t('{name} playing the clarinet', { name: TEACHER.name })}>
          {TEACHER.photos.length ? (
            <PhotoRotator />
          ) : (
            <>
              <Icon name="clarinet" size={84} color="rgba(255,255,255,0.07)" weight={1.4} />
              <Text style={styles.initials}>{TEACHER.initials}</Text>
            </>
          )}
        </View>

        <View style={[styles.frame, styles.videoFrame]}>
          {TEACHER.video !== null ? (
            <PerformanceClip source={TEACHER.video} />
          ) : (
            <>
              <View style={styles.play}>
                <Icon name="play" size={22} color={colors.onAccent} fill={colors.onAccent} weight={1.4} />
              </View>
              <Text style={styles.soon}>{t('Video coming soon')}</Text>
            </>
          )}
        </View>
      </View>

      <View style={styles.list}>
        {TEACHER.credentials.map((c, i) => (
          <View key={c.text} style={[styles.item, i > 0 && styles.itemRule]}>
            <View style={styles.itemIcon}>
              <Icon name={c.icon} size={18} color={colors.accent} fill={c.icon === 'star' ? colors.accent : undefined} weight={2} />
            </View>
            <Text style={styles.itemText}>{t(c.text)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** How long each photo stays up, and how long the cross-fade takes. */
const HOLD_MS = 3000;
const FADE_MS = 600;

/**
 * The photos take turns: every three seconds the next one fades in over the
 * last. A tap skips ahead. It stops while the page is out of view.
 */
function PhotoRotator() {
  const t = useT();
  const photos = TEACHER.photos;
  const focused = useIsFocused();
  const [shown, setShown] = useState(0);
  const fades = useRef(photos.map((_, i) => new Animated.Value(i === 0 ? 1 : 0))).current;
  const reduceMotion = useRef(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then((on) => { reduceMotion.current = on; }).catch(() => {});
  }, []);

  const shownRef = useRef(0);
  const show = (next: number) => {
    const cur = shownRef.current;
    if (next === cur) return;
    shownRef.current = next;
    const ms = reduceMotion.current ? 0 : FADE_MS;
    Animated.parallel([
      Animated.timing(fades[cur], { toValue: 0, duration: ms, useNativeDriver: true }),
      Animated.timing(fades[next], { toValue: 1, duration: ms, useNativeDriver: true }),
    ]).start();
    setShown(next);
  };

  // `tick` restarts the timer after a tap, so a skipped-to photo gets its full three seconds.
  useEffect(() => {
    if (!focused || photos.length < 2) return;
    const id = setInterval(() => show((shownRef.current + 1) % photos.length), HOLD_MS);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focused, tick, photos.length]);

  return (
    <Pressable
      style={StyleSheet.absoluteFill}
      onPress={() => { show((shownRef.current + 1) % photos.length); setTick((n) => n + 1); }}
      accessibilityRole="button"
      accessibilityHint={t('Shows the next photo')}
    >
      {photos.map((src, i) => (
        <Animated.Image key={i} source={src} style={[styles.photo, { opacity: fades[i] }]} resizeMode="cover" />
      ))}
      {photos.length > 1 && (
        <View style={styles.dots} pointerEvents="none">
          {photos.map((_, i) => (
            <View key={i} style={[styles.dot, i === shown && styles.dotOn]} />
          ))}
        </View>
      )}
    </Pressable>
  );
}

/**
 * A short performance clip. It plays through once, silently, when the page
 * opens (leaving any music the learner is playing alone), then stops on its
 * last frame. A tap while it plays turns the sound on from the top; a tap
 * after it stops plays it again with sound.
 */
function PerformanceClip({ source }: { source: number }) {
  const t = useT();
  const focused = useIsFocused();
  const player = useVideoPlayer(source, (p) => {
    p.loop = false;
    p.muted = true;
    p.audioMixingMode = 'mixWithOthers';
  });
  const { muted } = useEvent(player, 'mutedChange', { muted: player.muted });
  const [ended, setEnded] = useState(false);
  useEventListener(player, 'playToEnd', () => setEnded(true));

  useEffect(() => {
    if (focused) {
      if (!ended) player.play();
    } else {
      player.pause();
      // Leaving the page drops the sound, so coming back is quiet again.
      player.muted = true;
      player.audioMixingMode = 'mixWithOthers';
    }
  }, [focused, ended, player]);

  const playWithSound = () => {
    player.audioMixingMode = 'auto';
    player.muted = false;
    player.currentTime = 0;
    setEnded(false);
    player.play();
  };

  const onPress = () => {
    if (ended || player.muted) playWithSound();
    else {
      player.muted = true;
      player.audioMixingMode = 'mixWithOthers';
    }
  };

  return (
    <Pressable
      style={StyleSheet.absoluteFill}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('Performance video')}
      accessibilityHint={ended ? t('Plays the video again') : muted ? t('Turns the sound on') : t('Turns the sound off')}
    >
      <VideoView style={StyleSheet.absoluteFill} player={player} contentFit="cover" nativeControls={false} pointerEvents="none" />
      {ended ? (
        <View style={styles.center} pointerEvents="none">
          <View style={styles.replay}>
            <Icon name="play" size={22} color={colors.onAccent} fill={colors.onAccent} weight={1.4} />
          </View>
        </View>
      ) : (
        <View style={styles.sound} pointerEvents="none">
          <Speaker muted={muted} />
        </View>
      )}
    </Pressable>
  );
}

function Speaker({ muted }: { muted: boolean }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M4 9h3l5-4v14l-5-4H4z" fill="#fff" />
      {muted ? <Path d="M16 9l5 6M21 9l-5 6" /> : <Path d="M16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" />}
    </Svg>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space(4) },
  head: { gap: 2 },
  meet: { fontSize: 15, fontWeight: '700', color: colors.accent },
  name: { fontFamily: DISPLAY, fontSize: 34, lineHeight: 38, fontWeight: '800', letterSpacing: -0.9, color: colors.textHi },
  role: { fontSize: 15, fontWeight: '600', color: colors.textMid },

  media: { flexDirection: 'row', gap: space(3) },
  frame: {
    flex: 1,
    aspectRatio: 3 / 4,
    borderRadius: radius.xl,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.lineHi,
  },
  photoFrame: { backgroundColor: '#1B1C22' },
  videoFrame: { backgroundColor: '#0E0F13' },
  initials: { position: 'absolute', fontFamily: DISPLAY, fontSize: 44, fontWeight: '800', letterSpacing: 1, color: colors.textHi },
  play: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', paddingLeft: 3 },
  soon: { position: 'absolute', bottom: space(3), fontSize: 12, fontWeight: '700', color: colors.textMid },

  // An explicit size, or a require()d image draws at its own pixel size and looks zoomed in.
  photo: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  dots: { position: 'absolute', bottom: space(2.5), left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.45)' },
  dotOn: { width: 16, backgroundColor: '#fff' },
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  replay: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', paddingLeft: 3 },
  sound: {
    position: 'absolute',
    right: space(2.5),
    bottom: space(2.5),
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  list: { borderRadius: radius.xl, backgroundColor: colors.card, paddingHorizontal: space(4) },
  item: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: space(3.5) },
  itemRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lineHi },
  itemIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  itemText: { flex: 1, fontSize: 15, lineHeight: 21, fontWeight: '700', color: colors.textHi },
});
