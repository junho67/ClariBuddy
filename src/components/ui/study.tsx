import React from 'react';
import { Pressable, StyleSheet, View, ViewStyle } from 'react-native';
import { Text } from './Text';
import { colors, radius, space, type, DISPLAY } from '../../theme/theme';
import { Icon } from './Icon';

/**
 * The plain, dense parts a study app is made of.
 *
 * Deliberately unadorned: a screen whose job is to say "you're at 62% on
 * crossing the break, do these four things" gets worse the more decoration
 * sits between the learner and the number.
 */

/**
 * Section title, store-shelf style: bold heading, and a chevron when the
 * whole section opens somewhere.
 */
export function SectionHead({
  title,
  right,
  onPress,
}: {
  title: string;
  right?: React.ReactNode;
  onPress?: () => void;
}) {
  const body = (
    <View style={styles.sectionHead}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {onPress && <Icon name="chevron" size={18} color={colors.textMid} weight={2} />}
      <View style={styles.sectionFill} />
      {right}
    </View>
  );
  return onPress ? (
    <Pressable onPress={onPress} hitSlop={6} style={({ pressed }) => pressed && { opacity: 0.6 }}>
      {body}
    </Pressable>
  ) : (
    body
  );
}

/** Thin horizontal accuracy bar. */
export function Meter({
  value,
  height = 4,
  tint = colors.accent,
  track = colors.cardTop,
}: {
  /** 0-1, or undefined for "not attempted". */
  value?: number;
  height?: number;
  tint?: string;
  track?: string;
}) {
  const w = Math.max(0, Math.min(1, value ?? 0));
  return (
    <View style={[styles.meterTrack, { height, backgroundColor: track, borderRadius: height }]}>
      {value !== undefined && (
        <View
          style={{
            width: `${w * 100}%`,
            height,
            borderRadius: height,
            backgroundColor: tint,
          }}
        />
      )}
    </View>
  );
}

export function Chip({
  label,
  active,
  onPress,
  count,
}: {
  label: string;
  active?: boolean;
  onPress: () => void;
  count?: number;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.chip, active && styles.chipOn, pressed && { opacity: 0.7 }]}
    >
      <Text style={[styles.chipText, active && styles.chipTextOn]}>{label}</Text>
      {count !== undefined && (
        <Text style={[styles.chipCount, active && styles.chipTextOn]}>{count}</Text>
      )}
    </Pressable>
  );
}

/** A number with its caption, for the strip across the top of a screen. */
export function StatCell({
  value,
  caption,
  wide,
}: {
  value: string;
  caption: string;
  wide?: boolean;
}) {
  return (
    <View style={[styles.statCell, wide && { flex: 1.4 }]}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statCaption}>{caption}</Text>
    </View>
  );
}

export type RowStatus = 'done' | 'active' | 'todo' | 'locked';

const STATUS_COLOR: Record<RowStatus, string> = {
  done: colors.success,
  active: colors.accent,
  todo: colors.lineHi,
  locked: colors.line,
};

/**
 * One line of a list.
 *
 * The status rail on the left is the whole point: scanning a column of rails
 * tells you where you are in a unit without reading a word of it.
 */
export function ListRow({
  title,
  meta,
  right,
  status = 'todo',
  onPress,
  disabled,
  style,
}: {
  title: string;
  meta?: string;
  right?: React.ReactNode;
  status?: RowStatus;
  onPress?: () => void;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  const body = (
    <View style={[styles.row, style]}>
      <View style={[styles.rail, { backgroundColor: STATUS_COLOR[status] }]} />
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, disabled && { color: colors.textLow }]} numberOfLines={1}>
          {title}
        </Text>
        {!!meta && (
          <Text style={styles.rowMeta} numberOfLines={1}>
            {meta}
          </Text>
        )}
      </View>
      {right}
    </View>
  );
  if (!onPress || disabled) return body;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => pressed && { opacity: 0.6 }}>
      {body}
    </Pressable>
  );
}

/** Right-hand accuracy readout used on drill and lesson rows. */
export function Score({ value, tries }: { value?: number; tries?: number }) {
  return (
    <View style={styles.score}>
      <Text style={[styles.scoreValue, value === undefined && { color: colors.textLow }]}>
        {value === undefined ? '—' : `${Math.round(value * 100)}%`}
      </Text>
      {tries !== undefined && tries > 0 && <Text style={styles.scoreTries}>{tries} {tries === 1 ? 'try' : 'tries'}</Text>}
    </View>
  );
}

export function Tag({ label, tone = 'quiet' }: { label: string; tone?: 'quiet' | 'accent' | 'brass' }) {
  const color =
    tone === 'accent' ? colors.accent : tone === 'brass' ? colors.accent : colors.textMid;
  return (
    <View style={[styles.tag, { backgroundColor: tone === 'quiet' ? colors.cardHi : colors.accentSoft }]}>
      <Text style={[styles.tagText, { color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: space(1), marginBottom: space(3) },
  sectionTitle: { ...type.section },
  sectionFill: { flex: 1 },

  meterTrack: { width: '100%', overflow: 'hidden' },

  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(1.5),
    paddingHorizontal: space(3),
    height: 32,
    borderRadius: radius.pill,
    backgroundColor: colors.cardHi,
  },
  chipOn: { backgroundColor: colors.textHi },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.textMid },
  chipTextOn: { color: colors.onAccent },
  chipCount: { fontSize: 11, fontWeight: '700', color: colors.textLow },

  statCell: { flex: 1 },
  statValue: { fontFamily: DISPLAY, fontSize: 24, lineHeight: 28, fontWeight: '800', color: colors.textHi },
  statCaption: { fontSize: 11, lineHeight: 15, marginTop: 2, color: colors.textLow, fontWeight: '600' },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    paddingVertical: space(3),
  },
  rail: { width: 3, alignSelf: 'stretch', minHeight: 26, borderRadius: 2 },
  rowText: { flex: 1 },
  rowTitle: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: colors.paper },
  rowMeta: { fontSize: 12, lineHeight: 16, marginTop: 2, color: colors.textLow },

  score: { alignItems: 'flex-end', minWidth: 46 },
  scoreValue: { fontSize: 14, fontWeight: '700', color: colors.paper, fontVariant: ['tabular-nums'] },
  scoreTries: { fontSize: 10, color: colors.textLow, marginTop: 1 },

  tag: {
    paddingHorizontal: space(2),
    height: 20,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagText: { fontSize: 10.5, fontWeight: '700', letterSpacing: 0.3 },
});
