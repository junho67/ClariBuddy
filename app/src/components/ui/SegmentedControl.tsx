import React, { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Text } from './Text';
import { colors } from '../../theme/theme';

const PAD = 3;

/**
 * A row of choices with one raised thumb that glides to the chosen one, after
 * the iOS segmented control.
 *
 * Tap a segment, or press the thumb and slide it: it snaps from segment to
 * segment under the finger and commits on release, the way the system control
 * does. The thumb springs rather than jumps, so the change is easy to follow.
 */
export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  label = (v) => String(v),
  accessibilityLabel,
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  label?: (v: T) => string;
  accessibilityLabel?: string;
}) {
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.indexOf(value));
  /** The segment under the thumb while it is being dragged. */
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? index;

  const seg = width > 0 ? (width - PAD * 2) / options.length : 0;
  const x = useRef(new Animated.Value(0)).current;
  const placed = useRef(false);

  useEffect(() => {
    if (!seg) return;
    const to = shown * seg;
    if (!placed.current) {
      // The first time it has a size, put the thumb in place without a glide.
      x.setValue(to);
      placed.current = true;
      return;
    }
    Animated.spring(x, { toValue: to, useNativeDriver: false, speed: 22, bounciness: 5 }).start();
  }, [shown, seg, x]);

  // Kept in refs so the pan handlers made once still see current values.
  const live = useRef({ seg, index, options, onChange });
  live.current = { seg, index, options, onChange };
  const pressedOn = useRef<number | null>(null);
  /** Where the finger went down, so the drag is measured from there. */
  const pressX = useRef(0);
  const dragFrom = useRef(0);
  const dragTo = useRef<number | null>(null);

  /** The segment a drag of dx pixels from the thumb lands on. */
  const target = (pageX: number) => {
    const dx = pageX - pressX.current;
    const { seg: w, options: opts } = live.current;
    if (!w) return dragFrom.current;
    return Math.max(0, Math.min(opts.length - 1, dragFrom.current + Math.round(dx / w)));
  };

  const pan = useRef(
    PanResponder.create({
      // Only a drag that starts on the thumb moves it; elsewhere a tap selects.
      onMoveShouldSetPanResponderCapture: (_e, g) =>
        pressedOn.current !== null && pressedOn.current === live.current.index && Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderGrant: () => {
        dragFrom.current = live.current.index;
        dragTo.current = live.current.index;
      },
      onPanResponderMove: (_e, g) => {
        const i = target(g.moveX);
        if (i !== dragTo.current) {
          dragTo.current = i;
          setHover(i);
        }
      },
      onPanResponderRelease: (_e, g) => {
        // Taken from the whole drag, so a quick flick lands too.
        const i = target(g.moveX || pressX.current + g.dx);
        setHover(null);
        pressedOn.current = null;
        if (i !== live.current.index) live.current.onChange(live.current.options[i]);
      },
      onPanResponderTerminate: () => {
        setHover(null);
        pressedOn.current = null;
      },
    }),
  ).current;

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  return (
    <View
      style={styles.track}
      onLayout={onLayout}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      {...pan.panHandlers}
    >
      {seg > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[styles.thumb, { width: seg, transform: [{ translateX: x }] }]}
        />
      )}
      {options.map((o, i) => {
        const on = i === shown;
        // Hide the hairline next to the thumb, as the system control does.
        const divider = i > 0 && i !== shown && i - 1 !== shown;
        return (
          <Pressable
            key={String(o)}
            style={styles.segment}
            onPressIn={(e) => {
              pressedOn.current = i;
              pressX.current = e.nativeEvent.pageX;
            }}
            onPress={() => {
              pressedOn.current = null;
              if (o !== value) onChange(o);
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
          >
            {divider && <View style={styles.divider} />}
            <Text style={[styles.text, on && styles.textOn]}>{label(o)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    height: 40,
    padding: PAD,
    borderRadius: 11,
    backgroundColor: 'rgba(118,118,128,0.22)',
  },
  thumb: {
    position: 'absolute',
    top: PAD,
    bottom: PAD,
    left: PAD,
    borderRadius: 8,
    backgroundColor: '#5B5C63',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  divider: {
    position: 'absolute',
    left: 0,
    top: 9,
    bottom: 9,
    width: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  text: { fontSize: 14, fontWeight: '600', color: colors.textMid },
  textOn: { color: colors.textHi, fontWeight: '700' },
});
