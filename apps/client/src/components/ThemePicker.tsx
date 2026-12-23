// Appearance picker: one preview card per theme, drawn with that theme's own board art.

import React from 'react';
import { Pressable, View } from 'react-native';
import Svg, { G, Rect } from 'react-native-svg';
import { tr, type Terrain } from '@rosayayla/game-core';
import { THEME_IDS, THEMES, makeStyles, useTheme, type ThemeId } from '../theme';
import { useSettings } from '../game/settings';
import { SKINS, S } from './board/skins';
import { Text } from './Text';

const PREVIEW: [Terrain, number, number, number | null][] = [
  ['forest', -1, 0, 6],
  ['field', 1, 0, 8],
  ['pasture', 0, 1, 4],
];

function Preview({ id }: { id: ThemeId }) {
  const theme = THEMES[id];
  const skin = SKINS[id];
  const w = S * Math.sqrt(3);
  return (
    <Svg width={92} height={76} viewBox={`${-w * 1.05} ${-S * 1.1} ${w * 2.1} ${S * 3.6}`}>
      <Rect
        x={-w * 1.05}
        y={-S * 1.1}
        width={w * 2.1}
        height={S * 3.6}
        fill={skin.containerBg(theme)}
      />
      {PREVIEW.map(([terrain, col, row, n]) => {
        const x = (col * w) / 2;
        const y = row * S * 1.5;
        return (
          <G key={terrain} transform={`translate(${x} ${y})`}>
            {skin.under.map((layer, i) => (
              <G key={i}>{layer(theme, terrain)}</G>
            ))}
            {skin.tile(theme, terrain)}
            {n !== null && skin.token(theme, n, false)}
          </G>
        );
      })}
    </Svg>
  );
}

export function ThemePicker() {
  const t = useTheme();
  const s = useStyles();
  const current = useSettings((st) => st.theme);
  const set = useSettings((st) => st.set);
  return (
    <View style={{ gap: 8 }}>
      {THEME_IDS.map((id) => {
        const selected = current === id;
        return (
          <Pressable
            key={id}
            testID={`theme-${id}`}
            accessibilityRole="radio"
            aria-checked={selected}
            accessibilityLabel={tr.themes[id]}
            onPress={() => set({ theme: id })}
            style={({ pressed }) => [
              s.card,
              selected && { borderColor: t.c.selected, borderWidth: 3 },
              { opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <View style={s.preview}>
              <Preview id={id} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.name}>{tr.themes[id]}</Text>
              <Text style={s.desc}>{tr.themeDescriptions[id]}</Text>
            </View>
            <View style={[s.radio, selected && { borderColor: t.c.selected }]}>
              {selected && <View style={[s.radioDot, { backgroundColor: t.c.selected }]} />}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 8,
    borderRadius: t.radius,
    borderWidth: t.dark ? 1 : 2,
    borderColor: t.c.line,
    backgroundColor: t.c.surface,
    minHeight: 92,
  },
  preview: { width: 92, height: 76, borderRadius: 10, overflow: 'hidden' },
  name: { fontSize: 17, fontWeight: '700', color: t.c.ink },
  desc: { fontSize: 13, color: t.c.inkSoft, lineHeight: 18 },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: t.c.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 12, height: 12, borderRadius: 6 },
}));
