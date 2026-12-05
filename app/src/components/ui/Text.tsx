import React from 'react';
import {
  Text as RNText,
  TextInput as RNTextInput,
  StyleSheet,
  type TextInputProps,
  type TextProps,
  type TextStyle,
} from 'react-native';
import { BODY, DISPLAY, FONT_FILES, colors } from '../../theme/theme';
import { useT } from '../../i18n';

/**
 * Plain strings shown on screen are translated here, so every screen follows
 * the chosen language without each label calling t(). English is the key, and
 * a string with no translation shows as written. Text mixed with values
 * ("{n} notes") still goes through t() at the call site. Names and other
 * user content pass `raw` so they are never looked up.
 */
function useLocalized(children: React.ReactNode, raw?: boolean): React.ReactNode {
  const t = useT();
  if (raw) return children;
  if (typeof children === 'string') return t(children);
  if (Array.isArray(children) && children.every((c) => typeof c === 'string' || typeof c === 'number')) {
    const joined = children.join('');
    const out = t(joined);
    return out === joined ? children : out;
  }
  return children;
}

type LocalProps = TextProps & { raw?: boolean };

/**
 * Text in the app's typefaces.
 *
 * Custom fonts ship one file per weight, so `fontWeight` alone does nothing
 * (or fakes a bold on Android). This maps `fontFamily: 'display' | 'body'` and
 * the weight onto the right file, and leaves the weight at normal.
 */
function resolve(style: TextProps['style']): TextStyle {
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  const family = flat.fontFamily === DISPLAY ? 'display' : flat.fontFamily && flat.fontFamily !== BODY ? null : 'body';
  if (!family) return {};
  const files = FONT_FILES[family] as Record<number, string>;
  const asked = Number(flat.fontWeight === 'bold' ? 700 : flat.fontWeight === 'normal' ? 400 : flat.fontWeight ?? 400);
  const weights = Object.keys(files).map(Number);
  // Nearest weight the family actually has.
  const weight = weights.reduce((a, b) => (Math.abs(b - asked) < Math.abs(a - asked) ? b : a));
  return { fontFamily: files[weight], fontWeight: 'normal' };
}

export function Text({ style, children, raw, ...rest }: LocalProps) {
  const shown = useLocalized(children, raw);
  return (
    <RNText {...rest} style={[style, resolve(style)]}>
      {shown}
    </RNText>
  );
}

/**
 * Text for plain screens that don't style each line: readable on the app's
 * dark background unless a color is given. `Text` itself has no color, which
 * the browser and React Native draw as black, invisible on the dark screens.
 */
export function PlainText({ style, children, raw, ...rest }: LocalProps) {
  const shown = useLocalized(children, raw);
  const base = [{ color: colors.textHi, fontSize: 15, lineHeight: 22 }, style];
  return (
    <RNText {...rest} style={[base, resolve(base)]}>
      {shown}
    </RNText>
  );
}

export function TextInput({ style, placeholder, ...rest }: TextInputProps) {
  const t = useT();
  return <RNTextInput {...rest} placeholder={placeholder ? t(placeholder) : placeholder} style={[style, resolve(style)]} />;
}
