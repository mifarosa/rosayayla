// Theme access for components: the active theme, theme-aware style sheets and font helpers.

import { StyleSheet, type TextStyle } from 'react-native';
import { useSettings } from '../game/settings';
import { THEMES, type Fonts, type Theme, type ThemeId } from './themes';

export { THEMES, THEME_IDS, DEFAULT_THEME, type Theme, type ThemeId } from './themes';

export function useTheme(): Theme {
  return THEMES[useSettings((s) => s.theme)];
}

/**
 * Builds a hook returning a StyleSheet made from the active theme. Sheets are
 * created once per theme and cached, so components stay cheap to re-render.
 */
type Styles = Parameters<typeof StyleSheet.create>[0];

export function makeStyles<S extends Styles>(build: (t: Theme) => S & Styles) {
  const cache = new Map<ThemeId, Readonly<S>>();
  return function useStyles(): Readonly<S> {
    const t = useTheme();
    const cached = cache.get(t.id);
    if (cached) return cached;
    const sheet = StyleSheet.create<S>(build(t));
    cache.set(t.id, sheet);
    return sheet;
  };
}

type Weight = TextStyle['fontWeight'];

/** Maps a CSS-like weight to the theme's loaded font family (custom fonts carry their weight). */
export function fontKey(weight: Weight): keyof Omit<Fonts, 'display'> {
  switch (String(weight ?? '400')) {
    case '500':
    case '600':
      return 'medium';
    case '700':
    case 'bold':
      return 'bold';
    case '800':
    case '900':
      return 'heavy';
    default:
      return 'regular';
  }
}

/** Font family for a weight in a theme; use in SVG text and TextInput. */
export function fontFamily(t: Theme, weight?: Weight): string {
  return t.fonts[fontKey(weight)];
}
