// Visual themes. Every color, font and per-theme layout choice the UI uses
// comes from here; components read the active theme through useTheme().

import type { Resource, Terrain } from '@rosayayla/game-core';

export type ThemeId = 'kilim' | 'tabletop' | 'night';
export const THEME_IDS: ThemeId[] = ['kilim', 'tabletop', 'night'];
export const DEFAULT_THEME: ThemeId = 'tabletop';

export interface Palette {
  /** Screen background and its darker variant (board container, scrollbars). */
  bg: string;
  bgAlt: string;
  /** Text drawn directly on `bg` (titles, captions). */
  title: string;
  onBgSoft: string;
  /** Cards, sheets, bottom panel. */
  panel: string;
  /** Inputs, badges, small raised surfaces. */
  surface: string;
  ink: string;
  inkSoft: string;
  line: string;
  primary: string;
  primaryDark: string;
  onPrimary: string;
  secondary: string;
  secondaryDark: string;
  onSecondary: string;
  accent: string;
  onAccent: string;
  /** Selected chip. */
  selected: string;
  onSelected: string;
  danger: string;
  ok: string;
  highlight: string;
  backdrop: string;
}

export interface Fonts {
  regular: string;
  medium: string;
  bold: string;
  heavy: string;
  display: string;
}

export interface Theme {
  id: ThemeId;
  dark: boolean;
  c: Palette;
  terrain: Record<Terrain, string>;
  resource: Record<Resource, string>;
  /** Player piece fill/outline, and a text color readable on `panel`. */
  players: string[];
  playerStroke: string[];
  playerText: string[];
  fonts: Fonts;
  /** Corner radius of buttons and panels. */
  radius: number;
}

const kilim: Theme = {
  id: 'kilim',
  dark: false,
  c: {
    bg: '#F4E9D8',
    bgAlt: '#E8D7BC',
    title: '#8E2C1F',
    onBgSoft: '#6E5443',
    panel: '#FBF5EA',
    surface: '#FFFDF8',
    ink: '#3B2418',
    inkSoft: '#6E5443',
    line: '#C9B08E',
    primary: '#8E2C1F',
    primaryDark: '#6B1F15',
    onPrimary: '#FFFDF8',
    secondary: '#2E4A6B',
    secondaryDark: '#1F344D',
    onSecondary: '#FFFDF8',
    accent: '#D9A43B',
    onAccent: '#3B2418',
    selected: '#2E4A6B',
    onSelected: '#FFFDF8',
    danger: '#B03A2E',
    ok: '#4E7A3A',
    highlight: '#FFE08A',
    backdrop: 'rgba(30,20,14,0.55)',
  },
  terrain: {
    forest: '#4F6B3A',
    clay: '#B8643E',
    pasture: '#9DBF6B',
    field: '#E2BE5A',
    mountain: '#8C8478',
    steppe: '#D8C49A',
  },
  resource: {
    lumber: '#4F6B3A',
    brick: '#B8643E',
    sheep: '#8FB35E',
    wheat: '#D9A43B',
    copper: '#A8552B',
  },
  players: ['#C0392B', '#2E5C9A', '#F2F2F2', '#5E3A87'],
  playerStroke: ['#3B2418', '#3B2418', '#3B2418', '#3B2418'],
  playerText: ['#A8301F', '#2E5C9A', '#6E5443', '#5E3A87'],
  fonts: {
    regular: 'Rubik_400Regular',
    medium: 'Rubik_500Medium',
    bold: 'Rubik_700Bold',
    heavy: 'Rubik_700Bold',
    display: 'Rubik_700Bold',
  },
  radius: 12,
};

const tabletop: Theme = {
  id: 'tabletop',
  dark: false,
  c: {
    bg: '#6E4B2E',
    bgAlt: '#5E3F26',
    title: '#F6EBD3',
    onBgSoft: '#E9D9B8',
    panel: '#F6EBD3',
    surface: '#FFFDF5',
    ink: '#2E1E12',
    inkSoft: '#6B5233',
    line: '#D2BF9C',
    primary: '#B0281A',
    primaryDark: '#6E160D',
    onPrimary: '#FFFFFF',
    secondary: '#2F4E73',
    secondaryDark: '#1D3350',
    onSecondary: '#FFFFFF',
    accent: '#F2C14E',
    onAccent: '#2E1E12',
    selected: '#2F4E73',
    onSelected: '#FFFFFF',
    danger: '#A32617',
    ok: '#2F6B2A',
    highlight: '#FFE08A',
    backdrop: 'rgba(20,12,6,0.6)',
  },
  terrain: {
    forest: '#3F7D3A',
    clay: '#C46A3C',
    pasture: '#8CC05A',
    field: '#E8B93E',
    mountain: '#9A9287',
    steppe: '#DCC48E',
  },
  resource: {
    lumber: '#3F7D3A',
    brick: '#C46A3C',
    sheep: '#6E9E42',
    wheat: '#C9951F',
    copper: '#8E5A34',
  },
  players: ['#D63B2B', '#2F6FC2', '#F7F3EA', '#7A47B0'],
  playerStroke: ['#5C140D', '#14335E', '#6B5A44', '#3A1F5C'],
  playerText: ['#B0281A', '#2F6FC2', '#6B5233', '#7A47B0'],
  fonts: {
    regular: 'Nunito_600SemiBold',
    medium: 'Nunito_700Bold',
    bold: 'Nunito_800ExtraBold',
    heavy: 'Nunito_800ExtraBold',
    display: 'Fraunces_700Bold',
  },
  radius: 14,
};

const night: Theme = {
  id: 'night',
  dark: true,
  c: {
    bg: '#141A26',
    bgAlt: '#0F141E',
    title: '#EEF1F6',
    onBgSoft: '#A3AEC0',
    panel: '#1E2636',
    surface: '#27324A',
    ink: '#EEF1F6',
    inkSoft: '#A3AEC0',
    line: '#34415C',
    primary: '#F2B544',
    primaryDark: '#C98F22',
    onPrimary: '#2A1D05',
    secondary: '#2F6BD0',
    secondaryDark: '#1F4C9A',
    onSecondary: '#FFFFFF',
    accent: '#F2B544',
    onAccent: '#2A1D05',
    selected: '#F2B544',
    onSelected: '#2A1D05',
    danger: '#FF7A66',
    ok: '#7CCB6A',
    highlight: '#F2B544',
    backdrop: 'rgba(0,0,0,0.6)',
  },
  terrain: {
    forest: '#3C6B4A',
    clay: '#B5603F',
    pasture: '#6F9A4E',
    field: '#C99D36',
    mountain: '#646C7E',
    steppe: '#3E3A33',
  },
  resource: {
    lumber: '#5E9A6E',
    brick: '#D27A57',
    sheep: '#8FBF68',
    wheat: '#E0B54A',
    copper: '#C98A5A',
  },
  players: ['#FF6B57', '#4C9AFF', '#F4F4F4', '#B07CFF'],
  playerStroke: ['#0E121B', '#0E121B', '#0E121B', '#0E121B'],
  playerText: ['#FF8A7A', '#6FAEFF', '#F4F4F4', '#C49BFF'],
  fonts: {
    regular: 'Outfit_400Regular',
    medium: 'Outfit_600SemiBold',
    bold: 'Outfit_700Bold',
    heavy: 'Outfit_700Bold',
    display: 'Outfit_700Bold',
  },
  radius: 14,
};

export const THEMES: Record<ThemeId, Theme> = { kilim, tabletop, night };

export function isThemeId(v: unknown): v is ThemeId {
  return typeof v === 'string' && v in THEMES;
}
