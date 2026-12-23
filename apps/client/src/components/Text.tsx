// Theme-aware Text: picks the theme's font family for the requested weight and
// defaults to the theme's ink color. Use it instead of react-native's Text.

import React from 'react';
import { StyleSheet, Text as RNText, type TextProps, type TextStyle } from 'react-native';
import { fontKey, useTheme } from '../theme';

export interface ThemedTextProps extends TextProps {
  /** Use the theme's display face (titles, big numbers). */
  display?: boolean;
}

export function Text({ style, display, ...rest }: ThemedTextProps) {
  const t = useTheme();
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  const { fontWeight, ...other } = flat;
  const family = flat.fontFamily ?? (display ? t.fonts.display : t.fonts[fontKey(fontWeight)]);
  return <RNText {...rest} style={[{ color: t.c.ink }, other, { fontFamily: family }]} />;
}
