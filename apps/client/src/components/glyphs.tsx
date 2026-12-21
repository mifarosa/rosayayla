// Hand-made vector glyphs (resources, buildings, wolf, dice...). Each glyph is
// drawn in a 24x24 box and exported both as embeddable <G> content and as a
// standalone <Svg> icon.

import React from 'react';
import Svg, { Circle, Ellipse, G, Line, Path, Polygon, Rect } from 'react-native-svg';
import type { Resource } from '@rosayayla/game-core';
import { colors } from '../theme/colors';

const INK = colors.ink;

export function ResourceGlyph({ resource }: { resource: Resource }) {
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

/** Wolf head, centered at (0,0), ~1 unit radius. */
export function WolfShape() {
  return (
    <G>
      <Circle cx={0} cy={0} r={1} fill="#3B2418" opacity={0.35} />
      <Path
        d="M -0.7 -0.75 L -0.45 -0.15 L -0.55 0.2 L 0 0.85 L 0.55 0.2 L 0.45 -0.15 L 0.7 -0.75 L 0.25 -0.4 L -0.25 -0.4 Z"
        fill="#5A5048"
        stroke="#1E140E"
        strokeWidth={0.08}
      />
      <Circle cx={-0.22} cy={0.02} r={0.08} fill="#FFE08A" />
      <Circle cx={0.22} cy={0.02} r={0.08} fill="#FFE08A" />
      <Circle cx={0} cy={0.62} r={0.1} fill="#1E140E" />
    </G>
  );
}

export function FountainShape() {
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

/** Small terrain motifs (kilim style) drawn inside a hex of radius 1, centered at (0,0). */
export function TerrainMotif({ terrain }: { terrain: string }) {
  const c = 'rgba(59,36,24,0.35)';
  switch (terrain) {
    case 'forest':
      return (
        <G fill="#2F4A22" stroke={c} strokeWidth={0.03}>
          <Polygon points="-0.55,-0.25 -0.35,-0.7 -0.15,-0.25" />
          <Polygon points="0.15,-0.3 0.4,-0.78 0.65,-0.3" />
          <Polygon points="-0.2,0.0 0.0,-0.45 0.2,0.0" />
        </G>
      );
    case 'clay':
      return (
        <G fill="#8E4A2B" opacity={0.8}>
          <Rect x={-0.6} y={-0.55} width={0.36} height={0.18} />
          <Rect x={-0.18} y={-0.55} width={0.36} height={0.18} />
          <Rect x={0.24} y={-0.55} width={0.36} height={0.18} />
          <Rect x={-0.4} y={-0.33} width={0.36} height={0.18} />
          <Rect x={0.02} y={-0.33} width={0.36} height={0.18} />
        </G>
      );
    case 'pasture':
      return (
        <G>
          <Ellipse
            cx={-0.3}
            cy={-0.45}
            rx={0.2}
            ry={0.13}
            fill="#FFFDF8"
            stroke={c}
            strokeWidth={0.03}
          />
          <Ellipse
            cx={0.32}
            cy={-0.5}
            rx={0.2}
            ry={0.13}
            fill="#FFFDF8"
            stroke={c}
            strokeWidth={0.03}
          />
          <Path
            d="M -0.7 -0.15 Q -0.5 -0.3 -0.3 -0.15 Q -0.1 -0.3 0.1 -0.15 Q 0.3 -0.3 0.5 -0.15"
            fill="none"
            stroke="#6E8F42"
            strokeWidth={0.05}
          />
        </G>
      );
    case 'field':
      return (
        <G stroke="#A57B23" strokeWidth={0.06}>
          {[-0.5, -0.25, 0, 0.25, 0.5].map((x) => (
            <Line key={x} x1={x} y1={-0.2} x2={x} y2={-0.7} />
          ))}
        </G>
      );
    case 'mountain':
      return (
        <G>
          <Polygon points="-0.7,-0.15 -0.3,-0.75 0.1,-0.15" fill="#6B645A" />
          <Polygon points="-0.15,-0.15 0.3,-0.85 0.75,-0.15" fill="#7A7268" />
          <Polygon points="0.18,-0.66 0.3,-0.85 0.42,-0.66" fill="#FFFDF8" />
        </G>
      );
    case 'steppe':
      return (
        <G stroke="#A88E5E" strokeWidth={0.05} fill="none">
          <Path d="M -0.5 -0.3 L -0.45 -0.55 M -0.4 -0.3 L -0.35 -0.5 M 0.3 -0.35 L 0.35 -0.6 M 0.4 -0.35 L 0.45 -0.55" />
          <Circle cx={0} cy={-0.5} r={0.08} />
        </G>
      );
    default:
      return null;
  }
}

/** Kilim-style diamond border strip used for headers and panels. */
export function KilimStrip({ width, height = 14 }: { width: number; height?: number }) {
  const n = Math.max(1, Math.floor(width / height));
  const w = width / n;
  return (
    <Svg width={width} height={height}>
      <Rect x={0} y={0} width={width} height={height} fill={colors.madder} />
      {Array.from({ length: n }, (_, i) => (
        <G key={i}>
          <Polygon
            points={`${i * w + w / 2},1 ${i * w + w - 1},${height / 2} ${i * w + w / 2},${height - 1} ${i * w + 1},${height / 2}`}
            fill={colors.saffron}
          />
          <Polygon
            points={`${i * w + w / 2},${height * 0.3} ${i * w + w * 0.7},${height / 2} ${i * w + w / 2},${height * 0.7} ${i * w + w * 0.3},${height / 2}`}
            fill={colors.indigo}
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
        <Circle key={i} cx={x} cy={y} r={2.2} fill={value === 1 ? colors.madder : INK} />
      ))}
    </Svg>
  );
}

export function CardGlyph({ color = colors.indigo }: { color?: string }) {
  return (
    <G>
      <Rect x={5} y={3} width={14} height={18} rx={2} fill={color} stroke={INK} strokeWidth={1.2} />
      <Polygon points="12,7 16,12 12,17 8,12" fill={colors.saffron} />
    </G>
  );
}
