// Hand-made vector glyphs (resources, buildings, wolf, dice...). Each glyph is
// drawn in a 24x24 box and exported both as embeddable <G> content and as a
// standalone <Svg> icon.

import React from 'react';
import Svg, { Circle, Ellipse, G, Line, Path, Polygon, Rect } from 'react-native-svg';
import type { Resource, Season } from '@rosayayla/game-core';
import { useTheme, type Theme } from '../theme';

/** Outline color of the colorful glyphs: dark even in the dark theme, so fills stay crisp. */
export function glyphInk(t: Theme): string {
  return t.dark ? '#0E121B' : t.c.ink;
}

export function ResourceGlyph({ resource }: { resource: Resource }) {
  const INK = glyphInk(useTheme());
  switch (resource) {
    case 'lumber':
      return (
        <G>
          <Rect
            x={4}
            y={13}
            width={16}
            height={5}
            rx={2.5}
            fill="#8A5A34"
            stroke={INK}
            strokeWidth={1.2}
          />
          <Rect
            x={6}
            y={7}
            width={14}
            height={5}
            rx={2.5}
            fill="#A06B3E"
            stroke={INK}
            strokeWidth={1.2}
          />
          <Circle cx={6.5} cy={15.5} r={1.6} fill="#E3C79A" stroke={INK} strokeWidth={0.8} />
          <Circle cx={8.5} cy={9.5} r={1.6} fill="#E3C79A" stroke={INK} strokeWidth={0.8} />
        </G>
      );
    case 'brick':
      return (
        <G stroke={INK} strokeWidth={1.1} fill="#C46A45">
          <Rect x={3} y={14} width={8.5} height={5} />
          <Rect x={12.5} y={14} width={8.5} height={5} />
          <Rect x={7.5} y={8.5} width={9} height={5} />
          <Rect x={8} y={3.5} width={8} height={4.5} fill="#D98A62" />
        </G>
      );
    case 'sheep':
      return (
        <G>
          <Ellipse cx={12} cy={13} rx={8} ry={5.5} fill="#FFFDF8" stroke={INK} strokeWidth={1.2} />
          <Circle cx={7} cy={10} r={2.6} fill="#FFFDF8" stroke={INK} strokeWidth={1} />
          <Circle cx={12} cy={8.6} r={2.8} fill="#FFFDF8" stroke={INK} strokeWidth={1} />
          <Ellipse cx={19.5} cy={11.5} rx={2.6} ry={2.2} fill="#3B2418" />
          <Line x1={8} y1={18} x2={8} y2={21} stroke={INK} strokeWidth={1.6} />
          <Line x1={15} y1={18} x2={15} y2={21} stroke={INK} strokeWidth={1.6} />
        </G>
      );
    case 'wheat':
      return (
        <G stroke={INK} strokeWidth={1}>
          <Line x1={12} y1={22} x2={12} y2={6} strokeWidth={1.4} />
          {[0, 1, 2, 3].map((i) => (
            <G key={i}>
              <Ellipse
                cx={9.4}
                cy={8 + i * 3.4}
                rx={2.4}
                ry={1.3}
                fill="#E9B949"
                transform={`rotate(-35 9.4 ${8 + i * 3.4})`}
              />
              <Ellipse
                cx={14.6}
                cy={8 + i * 3.4}
                rx={2.4}
                ry={1.3}
                fill="#E9B949"
                transform={`rotate(35 14.6 ${8 + i * 3.4})`}
              />
            </G>
          ))}
          <Ellipse cx={12} cy={4.5} rx={1.3} ry={2.2} fill="#E9B949" />
        </G>
      );
    case 'copper':
      return (
        <G stroke={INK} strokeWidth={1.2}>
          <Polygon points="3,17 7,10 17,10 21,17" fill="#C0703A" />
          <Polygon points="7,10 9,6 19,6 17,10" fill="#E09358" />
          <Polygon points="17,10 19,6 21.5,12 21,17" fill="#9A5228" />
          <Line x1={8} y1={13.5} x2={15} y2={13.5} stroke="#F5C08E" strokeWidth={1} />
        </G>
      );
  }
}

export function ResourceIcon({ resource, size = 24 }: { resource: Resource; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <ResourceGlyph resource={resource} />
    </Svg>
  );
}

/** House glyph; `fill` is the player color. Drawn centered on (0,0), ~1 unit radius. */
export function HouseShape({ fill, stroke }: { fill: string; stroke: string }) {
  return (
    <G>
      <Path
        d="M -0.8 -0.1 L 0 -0.9 L 0.8 -0.1 L 0.8 0.75 L -0.8 0.75 Z"
        fill={fill}
        stroke={stroke}
        strokeWidth={0.14}
      />
      <Rect x={-0.18} y={0.25} width={0.36} height={0.5} fill={stroke} />
    </G>
  );
}

export function MansionShape({ fill, stroke }: { fill: string; stroke: string }) {
  return (
    <G>
      <Path
        d="M -1.1 0.8 L -1.1 -0.2 L -0.55 -0.75 L 0 -0.2 L 0 -0.5 L 0.55 -1.05 L 1.1 -0.5 L 1.1 0.8 Z"
        fill={fill}
        stroke={stroke}
        strokeWidth={0.14}
      />
      <Rect x={-0.75} y={0.1} width={0.3} height={0.3} fill={stroke} />
      <Rect x={0.4} y={-0.3} width={0.3} height={0.3} fill={stroke} />
      <Rect x={-0.12} y={0.3} width={0.34} height={0.5} fill={stroke} />
    </G>
  );
}

export function DairyShape({ fill, stroke }: { fill: string; stroke: string }) {
  return (
    <G>
      <Path
        d="M -0.95 -0.05 L 0 -0.85 L 0.95 -0.05 L 0.95 0.8 L -0.95 0.8 Z"
        fill={fill}
        stroke={stroke}
        strokeWidth={0.14}
      />
      {/* milk can */}
      <Path
        d="M -0.25 0.75 L -0.3 0.15 L -0.12 0 L 0.12 0 L 0.3 0.15 L 0.25 0.75 Z"
        fill="#FFFDF8"
        stroke={stroke}
        strokeWidth={0.08}
      />
      <Rect
        x={-0.15}
        y={-0.12}
        width={0.3}
        height={0.12}
        fill="#FFFDF8"
        stroke={stroke}
        strokeWidth={0.06}
      />
    </G>
  );
}

export function FountainShape() {
  const INK = glyphInk(useTheme());
  return (
    <G>
      <Rect
        x={-0.6}
        y={-0.1}
        width={1.2}
        height={0.7}
        rx={0.1}
        fill="#E8E2D6"
        stroke={INK}
        strokeWidth={0.08}
      />
      <Path
        d="M -0.35 -0.1 Q -0.35 -0.7 0 -0.7 Q 0.35 -0.7 0.35 -0.1"
        fill="none"
        stroke={INK}
        strokeWidth={0.08}
      />
      <Path d="M 0 -0.4 Q 0.15 0 0 0.25" fill="none" stroke="#5D8796" strokeWidth={0.12} />
    </G>
  );
}

/** Kilim-style diamond border strip used for headers and panels. */
export function KilimStrip({ width, height = 14 }: { width: number; height?: number }) {
  const { c } = useTheme();
  const n = Math.max(1, Math.floor(width / height));
  const w = width / n;
  return (
    <Svg width={width} height={height}>
      <Rect x={0} y={0} width={width} height={height} fill={c.primary} />
      {Array.from({ length: n }, (_, i) => (
        <G key={i}>
          <Polygon
            points={`${i * w + w / 2},1 ${i * w + w - 1},${height / 2} ${i * w + w / 2},${height - 1} ${i * w + 1},${height / 2}`}
            fill={c.accent}
          />
          <Polygon
            points={`${i * w + w / 2},${height * 0.3} ${i * w + w * 0.7},${height / 2} ${i * w + w / 2},${height * 0.7} ${i * w + w * 0.3},${height / 2}`}
            fill={c.secondary}
          />
        </G>
      ))}
    </Svg>
  );
}

/** One die face. */
export function DieFace({
  value,
  size = 36,
  color = '#FFFDF8',
}: {
  value: number;
  size?: number;
  color?: string;
}) {
  const t = useTheme();
  const INK = glyphInk(t);
  const dots: [number, number][] =
    ({
      1: [[12, 12]],
      2: [
        [7, 7],
        [17, 17],
      ],
      3: [
        [6, 6],
        [12, 12],
        [18, 18],
      ],
      4: [
        [7, 7],
        [17, 7],
        [7, 17],
        [17, 17],
      ],
      5: [
        [6, 6],
        [18, 6],
        [12, 12],
        [6, 18],
        [18, 18],
      ],
      6: [
        [7, 6],
        [17, 6],
        [7, 12],
        [17, 12],
        [7, 18],
        [17, 18],
      ],
    }[value as 1 | 2 | 3 | 4 | 5 | 6] as [number, number][]) ?? [];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x={1} y={1} width={22} height={22} rx={5} fill={color} stroke={INK} strokeWidth={1.4} />
      {dots.map(([x, y], i) => (
        <Circle key={i} cx={x} cy={y} r={2.2} fill={value === 1 ? '#B0281A' : INK} />
      ))}
    </Svg>
  );
}

export function CardGlyph({ color }: { color?: string }) {
  const t = useTheme();
  return (
    <G>
      <Rect
        x={5}
        y={3}
        width={14}
        height={18}
        rx={2}
        fill={color ?? t.c.secondary}
        stroke={glyphInk(t)}
        strokeWidth={1.2}
      />
      <Polygon points="12,7 16,12 12,17 8,12" fill={t.c.accent} />
    </G>
  );
}

const SEASON_COLORS: Record<Season, [string, string]> = {
  spring: ['#E0567A', '#5E9A4A'],
  summer: ['#F2B544', '#E08A1E'],
  autumn: ['#D2691E', '#8E4A1F'],
  winter: ['#7FB3E0', '#3F6FA0'],
};

/** Season emblem (replaces the emoji used before, so it looks the same on every platform). */
export function SeasonGlyph({ season, size = 20 }: { season: Season; size?: number }) {
  const [a, b] = SEASON_COLORS[season];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden>
      {season === 'spring' && (
        <G>
          <Path d="M12 21 V12" stroke={b} strokeWidth={2} strokeLinecap="round" />
          <Path d="M12 16 Q7 15 6 11 Q10 11 12 15" fill={b} />
          <Path d="M7 5 L9.5 8 L12 4 L14.5 8 L17 5 L17 10 Q17 13 12 13 Q7 13 7 10 Z" fill={a} />
        </G>
      )}
      {season === 'summer' && (
        <G>
          <Circle cx={12} cy={12} r={4.5} fill={a} />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <Line
              key={deg}
              x1={12}
              y1={3}
              x2={12}
              y2={5.5}
              stroke={b}
              strokeWidth={2}
              strokeLinecap="round"
              transform={`rotate(${deg} 12 12)`}
            />
          ))}
        </G>
      )}
      {season === 'autumn' && (
        <G>
          <Path d="M12 3 Q20 8 18 15 Q15 20 7 19 Q4 12 12 3 Z" fill={a} />
          <Path d="M5 21 L15 9" stroke={b} strokeWidth={1.6} strokeLinecap="round" />
        </G>
      )}
      {season === 'winter' && (
        <G stroke={b} strokeWidth={1.8} strokeLinecap="round">
          {[0, 60, 120].map((deg) => (
            <G key={deg} transform={`rotate(${deg} 12 12)`}>
              <Line x1={12} y1={3} x2={12} y2={21} />
              <Line x1={9.5} y1={5} x2={12} y2={7.5} />
              <Line x1={14.5} y1={5} x2={12} y2={7.5} />
              <Line x1={9.5} y1={19} x2={12} y2={16.5} />
              <Line x1={14.5} y1={19} x2={12} y2={16.5} />
            </G>
          ))}
          <Circle cx={12} cy={12} r={1.6} fill={a} stroke="none" />
        </G>
      )}
    </Svg>
  );
}

/** Line icons (24x24, stroked) for buttons and compact labels. */
const ICON_PATHS = {
  build: 'M4 20 V10 L12 4 L20 10 V20 Z M10 20 V15 H14 V20',
  trade: 'M4 8 H17 L14 5 M20 16 H7 L10 19',
  cards: 'M5 4 H16 V20 H5 Z M19 7 V20 H9',
  log: 'M5 4 H19 V20 H5 Z M9 9 H15 M9 13 H15 M9 17 H12',
  check: 'M5 12.5 L10 17.5 L19 7',
  hand: 'M4 7 H13 V19 H4 Z M9 4 H19 V16 H15',
  scroll:
    'M7 4 H18 V17 Q18 20 15 20 H6 Q4 20 4 18 V16 H15 V18 Q15 20 17 20 M7 4 Q5 4 5 6 V16 M9 8 H15 M9 12 H14',
  bot: 'M6 9 H18 V19 H6 Z M12 9 V5 M10 13 H10.01 M14 13 H14.01 M9 16 H15 M3 13 V15 M21 13 V15',
  trophy:
    'M7 4 H17 V9 Q17 14 12 14 Q7 14 7 9 Z M7 6 H4 Q4 10 7 10 M17 6 H20 Q20 10 17 10 M12 14 V18 M8 20 H16',
  path: 'M5 19 L9 13 L13 15 L19 5',
  dog: 'M5 19 V12 L8 9 L8 5 L11 8 H15 L18 11 V19 M8 13 H8.01 M5 15 H11',
  medal: 'M8 3 L12 9 L16 3 M12 21 A5 5 0 1 0 12 11 A5 5 0 1 0 12 21 Z',
  fountain: 'M5 20 H19 M7 20 V15 H17 V20 M12 15 V8 M12 8 Q8 8 8 12 M12 8 Q16 8 16 12',
  dice: 'M4 4 H20 V20 H4 Z M8.5 8.5 H8.51 M15.5 8.5 H15.51 M12 12 H12.01 M8.5 15.5 H8.51 M15.5 15.5 H15.51',
} as const;
export type IconName = keyof typeof ICON_PATHS;

export function Icon({
  name,
  size = 20,
  color,
  strokeWidth = 2,
}: {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  const t = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden>
      <Path
        d={ICON_PATHS[name]}
        fill="none"
        stroke={color ?? t.c.ink}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
