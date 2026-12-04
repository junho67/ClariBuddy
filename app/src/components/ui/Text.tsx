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

export function Text({ style, ...rest }: TextProps) {
  return <RNText {...rest} style={[style, resolve(style)]} />;
}

/**
 * Text for plain screens that don't style each line: readable on the app's
 * dark background unless a color is given. `Text` itself has no color, which
 * the browser and React Native draw as black, invisible on the dark screens.
 */
export function PlainText({ style, ...rest }: TextProps) {
  const base = [{ color: colors.textHi, fontSize: 15, lineHeight: 22 }, style];
  return <RNText {...rest} style={[base, resolve(base)]} />;
}

export function TextInput({ style, ...rest }: TextInputProps) {
  return <RNTextInput {...rest} style={[style, resolve(style)]} />;
}
