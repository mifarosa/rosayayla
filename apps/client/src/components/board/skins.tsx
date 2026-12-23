// Board artwork per theme: sea/background, hex tiles, number tokens, harbors and the wolf.
// Hex art is drawn in a local box where the hex radius is S (33), centered at (0,0); the
// board scales it to UNIT. Everything is plain react-native-svg so it renders on all platforms.

import React from 'react';
import {
  Circle,
  Defs,
  Ellipse,
  G,
  Line,
  Path,
  Pattern,
  Polygon,
  Rect,
  Text as SvgText,
} from 'react-native-svg';
import { pips, type HarborType, type Terrain } from '@rosayayla/game-core';
import type { Theme, ThemeId } from '../../theme';
import { UNIT, type ViewBox } from '../../game/geometry';
import { ResourceGlyph } from '../glyphs';

/** Hex radius in the local art box. */
export const S = 33;
/** Local art box -> board units. */
export const K = UNIT / S;

function hex(r: number, dx = 0, dy = 0): string {
  const out: string[] = [];
  for (let i = 0; i < 6; i++) {
    const a = ((60 * i - 90) * Math.PI) / 180;
    out.push(`${(dx + r * Math.cos(a)).toFixed(1)},${(dy + r * Math.sin(a)).toFixed(1)}`);
  }
  return out.join(' ');
}

const hot = (n: number) => n === 6 || n === 8;

export interface HarborAnchor {
  x: number;
  y: number;
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

export interface BoardSkin {
  /** Fills the board container, also outside the board while panning. */
  containerBg: (t: Theme) => string;
  background: (t: Theme, vb: ViewBox) => React.ReactNode;
  /** Layers drawn under all tiles (each one for every hex, in order). */
  under: ((t: Theme, terrain: Terrain) => React.ReactNode)[];
  tile: (t: Theme, terrain: Terrain) => React.ReactNode;
  token: (t: Theme, n: number, flash: boolean) => React.ReactNode;
  harbor: (t: Theme, a: HarborAnchor, type: HarborType, ratio: number) => React.ReactNode;
  wolf: (t: Theme) => React.ReactNode;
  /** Wolf position (local units) on a hex with / without a number token. */
  wolfY: (hasNumber: boolean) => number;
  pieceScale: number;
  pieceShadow: boolean;
  pathWidth: [number, number];
}

/** Big rectangle around the board so patterns also cover the letterboxed area. */
function around(vb: ViewBox) {
  return { x: vb.x - vb.w, y: vb.y - vb.h, width: vb.w * 3, height: vb.h * 3 };
}

function pipsRow(n: number, y: number, fill: string, gap = 2.6, r = 1) {
  const p = pips(n);
  return Array.from({ length: p }, (_, k) => (
    <Circle key={k} cx={(k - (p - 1) / 2) * gap} cy={y} r={r} fill={fill} />
  ));
}

function harborLabel(type: HarborType, ratio: number) {
  return { generic: type === 'generic', text: `${ratio}:1` };
}

// ---------------------------------------------------------------------------
// Kilim: flat woven look, thick ink outlines, indigo sea with zigzag waves.

const KILIM_TONE: Record<Terrain, string> = {
  forest: '#3A5129',
  clay: '#93492A',
  pasture: '#7DA04D',
  field: '#C99E33',
  mountain: '#6E675D',
  steppe: '#BFA877',
};

function kilimMark(terrain: Terrain, x: number, color: string) {
  switch (terrain) {
    case 'forest':
      return <Path d={`M${x - 4} 3 L${x} -4 L${x + 4} 3 Z`} fill={color} />;
    case 'clay':
      return <Rect x={x - 3} y={-3} width={6} height={6} fill={color} />;
    case 'pasture':
      return <Circle cx={x} cy={0} r={3.2} fill={color} />;
    case 'field':
      return (
        <Path d={`M${x - 3} -4 V4 M${x} -4 V4 M${x + 3} -4 V4`} stroke={color} strokeWidth={1.6} />
      );
    case 'mountain':
      return (
        <Path
          d={`M${x - 5} 3 L${x - 1} -4 L${x + 1} -1 L${x + 2.5} -3 L${x + 5} 3 Z`}
          fill={color}
        />
      );
    default:
      return (
        <G>
          <Circle cx={x - 2.5} cy={0} r={1.3} fill={color} />
          <Circle cx={x + 2.5} cy={0} r={1.3} fill={color} />
        </G>
      );
  }
}

const kilim: BoardSkin = {
  containerBg: (t) => t.c.secondary,
  background: (t, vb) => (
    <G>
      <Defs>
        <Pattern id="kilimWaves" width={20} height={40} patternUnits="userSpaceOnUse">
          <Path
            d="M0 20 L5 14 L10 20 L15 14 L20 20"
            fill="none"
            stroke="#3E5F84"
            strokeWidth={2.2}
          />
        </Pattern>
      </Defs>
      <Rect {...around(vb)} fill={t.c.secondary} />
      <Rect {...around(vb)} fill="url(#kilimWaves)" />
    </G>
  ),
  under: [],
  tile: (t, terrain) => (
    <G>
      <Polygon
        points={hex(S)}
        fill={t.terrain[terrain]}
        stroke={t.c.ink}
        strokeWidth={2.4}
        strokeLinejoin="round"
      />
      <Polygon
        points={hex(S * 0.74)}
        fill="none"
        stroke="#FBF5EA"
        strokeOpacity={0.55}
        strokeWidth={1.2}
        strokeDasharray="3 3"
      />
      <Path
        d={`M0 ${-S * 0.62} L${S * 0.5} 0 L0 ${S * 0.62} L${-S * 0.5} 0 Z`}
        fill={KILIM_TONE[terrain]}
      />
      {kilimMark(terrain, -S * 0.62, '#FBF5EA')}
      {kilimMark(terrain, S * 0.62, '#FBF5EA')}
    </G>
  ),
  token: (t, n, flash) => (
    <G>
      <Circle
        r={11.5}
        fill={flash ? t.c.highlight : t.c.panel}
        stroke={hot(n) ? t.c.primary : t.c.secondary}
        strokeWidth={2.6}
      />
      <SvgText
        y={3.8}
        fontSize={11}
        fontFamily={t.fonts.bold}
        fontWeight="bold"
        textAnchor="middle"
        fill={hot(n) ? t.c.primary : t.c.ink}
      >
        {String(n)}
      </SvgText>
      {pipsRow(n, 16.5, '#FBF5EA')}
    </G>
  ),
  harbor: (t, a, type, ratio) => {
    const l = harborLabel(type, ratio);
    return (
      <G>
        <Line
          x1={a.ax}
          y1={a.ay}
          x2={a.x}
          y2={a.y}
          stroke="#FBF5EA"
          strokeOpacity={0.75}
          strokeWidth={2}
          strokeDasharray="3 3"
        />
        <Line
          x1={a.bx}
          y1={a.by}
          x2={a.x}
          y2={a.y}
          stroke="#FBF5EA"
          strokeOpacity={0.75}
          strokeWidth={2}
          strokeDasharray="3 3"
        />
        <G transform={`translate(${a.x} ${a.y}) scale(${K})`}>
          <Rect
            x={l.generic ? -11 : -15}
            y={-8}
            width={l.generic ? 22 : 30}
            height={16}
            rx={3}
            fill={t.c.accent}
            stroke={t.c.ink}
            strokeWidth={1.4}
          />
          {!l.generic && (
            <G transform="translate(-14.5 -6.5) scale(0.54)">
              <ResourceGlyph resource={type as Exclude<HarborType, 'generic'>} />
            </G>
          )}
          <SvgText
            x={l.generic ? 0 : 5}
            y={3.5}
            fontSize={8.5}
            fontFamily={t.fonts.bold}
            fontWeight="bold"
            textAnchor="middle"
            fill={t.c.ink}
          >
            {l.text}
          </SvgText>
        </G>
      </G>
    );
  },
  wolf: (t) => (
    <G>
      <Circle r={12} fill={t.c.ink} />
      <Path d="M-7 -4 l2 -9 5 6z M7 -4 l-2 -9 -5 6z" fill={t.c.ink} />
      <Circle cx={-4} cy={-1} r={1.6} fill={t.c.accent} />
      <Circle cx={4} cy={-1} r={1.6} fill={t.c.accent} />
    </G>
  ),
  wolfY: (n) => (n ? -17 : 0),
  pieceScale: 14,
  pieceShadow: false,
  pathWidth: [10, 6],
};

// ---------------------------------------------------------------------------
// Tabletop: raised illustrated tiles on a wooden table, island with shallow water.

function tabletopArt(terrain: Terrain) {
  const y = -S * 0.38;
  switch (terrain) {
    case 'forest':
      return [-9, 0, 9].map((dx, k) => {
        const lift = k === 1 ? 3 : 0;
        return (
          <G key={dx}>
            <Path
              d={`M${dx - 5.5} ${y + 5 - lift} L${dx} ${y - 8 - lift} L${dx + 5.5} ${y + 5 - lift} Z`}
              fill="#24502A"
            />
            <Rect x={dx - 1} y={y + 5 - lift} width={2} height={3} fill="#5A3A22" />
          </G>
        );
      });
    case 'pasture':
      return [-7, 7].map((dx) => (
        <G key={dx}>
          <Ellipse
            cx={dx}
            cy={y}
            rx={6}
            ry={4.2}
            fill="#FFFDF5"
            stroke="#5E6B3A"
            strokeWidth={0.8}
          />
          <Circle cx={dx + 5.5} cy={y - 1.5} r={2.2} fill="#3A2F28" />
        </G>
      ));
    case 'field':
      return [-8, -4, 0, 4, 8].map((dx) => (
        <G key={dx}>
          <Line x1={dx} y1={y + 7} x2={dx} y2={y - 6} stroke="#A9771A" strokeWidth={1.4} />
          <Ellipse cx={dx} cy={y - 6} rx={1.6} ry={3} fill="#A9771A" />
        </G>
      ));
    case 'mountain':
      return (
        <G>
          <Path
            d={`M-13 ${y + 7} L-4 ${y - 8} L2 ${y + 1} L6 ${y - 4} L13 ${y + 7} Z`}
            fill="#6B645A"
          />
          <Path d={`M-7 ${y - 3} L-4 ${y - 8} L-1 ${y - 3} Z`} fill="#FFFFFF" />
        </G>
      );
    case 'clay':
      return (
        [
          [-7, -3],
          [3, -3],
          [-2, 3],
          [8, 3],
          [-12, 3],
        ] as const
      ).map(([dx, dy]) => (
        <Rect
          key={`${dx},${dy}`}
          x={dx - 4}
          y={y + dy - 2.5}
          width={9}
          height={5}
          rx={1}
          fill="#8E4426"
        />
      ));
    default:
      return [-8, 0, 8].map((dx) => (
        <Path
          key={dx}
          d={`M${dx - 3} ${y + 4} l1.5 -6 M${dx} ${y + 4} v-7 M${dx + 3} ${y + 4} l-1.5 -6`}
          stroke="#9C8550"
          strokeWidth={1.2}
          strokeLinecap="round"
        />
      ));
  }
}

const tabletop: BoardSkin = {
  containerBg: (t) => t.c.bg,
  background: (t, vb) => (
    <G>
      <Defs>
        <Pattern id="woodGrain" width={61} height={40} patternUnits="userSpaceOnUse">
          <Rect x={0} y={0} width={2} height={40} fill="#000000" fillOpacity={0.07} />
          <Rect x={23} y={0} width={2} height={40} fill="#FFFFFF" fillOpacity={0.05} />
          <Rect x={41} y={0} width={1} height={40} fill="#000000" fillOpacity={0.05} />
        </Pattern>
      </Defs>
      <Rect {...around(vb)} fill={t.c.bg} />
      <Rect {...around(vb)} fill="url(#woodGrain)" />
      <Rect x={vb.x + 8} y={vb.y + 8} width={vb.w - 16} height={vb.h - 16} rx={90} fill="#3F8197" />
      <Rect
        x={vb.x + 22}
        y={vb.y + 22}
        width={vb.w - 44}
        height={vb.h - 44}
        rx={78}
        fill="none"
        stroke="#6FAFC2"
        strokeWidth={3}
        strokeDasharray="1 14"
        strokeLinecap="round"
      />
    </G>
  ),
  under: [
    () => <Polygon points={hex(S + 9, 0, 2)} fill="#7DBACB" />,
    () => <Polygon points={hex(S, 0, 4)} fill="#1E140C" fillOpacity={0.45} />,
  ],
  tile: (t, terrain) => (
    <G>
      <Polygon
        points={hex(S - 0.8)}
        fill={t.terrain[terrain]}
        stroke="#2E1E12"
        strokeOpacity={0.5}
        strokeWidth={1.2}
        strokeLinejoin="round"
      />
      <Polygon
        points={hex(S - 3.5)}
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity={0.28}
        strokeWidth={1.5}
      />
      {tabletopArt(terrain)}
    </G>
  ),
  token: (t, n, flash) => {
    const color = hot(n) ? '#B0281A' : t.c.ink;
    return (
      <G transform={`translate(0 ${S * 0.3})`}>
        <Circle cy={1.5} r={11} fill="#000000" fillOpacity={0.3} />
        <Circle r={11} fill={flash ? t.c.highlight : t.c.panel} stroke="#B89D6E" strokeWidth={1} />
        <SvgText
          y={3.2}
          fontSize={11.5}
          fontFamily={t.fonts.display}
          fontWeight="bold"
          textAnchor="middle"
          fill={color}
        >
          {String(n)}
        </SvgText>
        {pipsRow(n, 7, color, 2.4, 0.9)}
      </G>
    );
  },
  harbor: (t, a, type, ratio) => {
    const l = harborLabel(type, ratio);
    return (
      <G>
        <Line
          x1={a.ax}
          y1={a.ay}
          x2={a.x}
          y2={a.y}
          stroke="#4A2E18"
          strokeOpacity={0.6}
          strokeWidth={2}
          strokeDasharray="2 4"
        />
        <Line
          x1={a.bx}
          y1={a.by}
          x2={a.x}
          y2={a.y}
          stroke="#4A2E18"
          strokeOpacity={0.6}
          strokeWidth={2}
          strokeDasharray="2 4"
        />
        <G transform={`translate(${a.x} ${a.y}) scale(${K})`}>
          <Ellipse cy={4} rx={13} ry={4} fill="#000000" fillOpacity={0.25} />
          <Path d="M-12 0 h24 l-4 7 h-16 z" fill="#8A5A34" stroke="#4A2E18" strokeWidth={1} />
          <Line x1={0} y1={0} x2={0} y2={-14} stroke="#4A2E18" strokeWidth={1.2} />
          <Path d="M1 -13 l9 7 h-9 z" fill="#FFFDF5" />
          <Rect
            x={l.generic ? -10 : -14}
            y={9}
            width={l.generic ? 20 : 28}
            height={12}
            rx={3}
            fill={t.c.panel}
            stroke="#4A2E18"
            strokeWidth={0.8}
          />
          {!l.generic && (
            <G transform="translate(-13.5 9.5) scale(0.46)">
              <ResourceGlyph resource={type as Exclude<HarborType, 'generic'>} />
            </G>
          )}
          <SvgText
            x={l.generic ? 0 : 5}
            y={18.2}
            fontSize={8}
            fontFamily={t.fonts.bold}
            fontWeight="bold"
            textAnchor="middle"
            fill={t.c.ink}
          >
            {l.text}
          </SvgText>
        </G>
      </G>
    );
  },
  wolf: () => (
    <G>
      <Ellipse cx={1.5} cy={9} rx={10} ry={3} fill="#000000" fillOpacity={0.35} />
      <Path
        d="M-8 8 L-9 -8 L-4 -3 H4 L9 -8 L8 8 Z"
        fill="#4A4A52"
        stroke="#1C1C22"
        strokeWidth={1.2}
        strokeLinejoin="round"
      />
      <Circle cx={-3.5} cy={1} r={1.5} fill="#F2C14E" />
      <Circle cx={3.5} cy={1} r={1.5} fill="#F2C14E" />
    </G>
  ),
  wolfY: (n) => (n ? -9 : 0),
  pieceScale: 17,
  pieceShadow: true,
  pathWidth: [11, 7],
};

// ---------------------------------------------------------------------------
// Night: inset rounded tiles floating on a starry sky, monoline icons, glowing hot numbers.

const NIGHT_ICON: Record<Terrain, string> = {
  forest: 'M12 3l6 9h-4l4 6H6l4-6H6z M12 18v3',
  clay: 'M4 9h7v5H4zM13 9h7v5h-7zM8 15h8',
  pasture:
    'M6 15c-2 0-3-1.5-2.5-3S5 9.5 7 10c.5-2 2.5-3 4.5-2.3 1.5-1.2 4-.8 5 1 2-.2 3.2 1.5 2.7 3.3H6z',
  field:
    'M12 21V6M12 9c-2-1-3-3-3-5 2 1 3 3 3 5zM12 9c2-1 3-3 3-5-2 1-3 3-3 5zM12 14c-2-1-3-3-3-5 2 1 3 3 3 5zM12 14c2-1 3-3 3-5-2 1-3 3-3 5z',
  mountain: 'M3 19l6-11 4 6 2-3 6 8z',
  steppe: 'M7 17l1-5M12 17V10M17 17l-1-5',
};

const night: BoardSkin = {
  containerBg: (t) => t.c.bg,
  background: (t, vb) => (
    <G>
      <Defs>
        <Pattern id="nightStars" width={150} height={130} patternUnits="userSpaceOnUse">
          <Circle cx={12} cy={20} r={1.6} fill="#FFFFFF" fillOpacity={0.3} />
          <Circle cx={70} cy={8} r={1} fill="#FFFFFF" fillOpacity={0.2} />
          <Circle cx={118} cy={46} r={1.4} fill="#FFFFFF" fillOpacity={0.25} />
          <Circle cx={40} cy={84} r={1} fill="#FFFFFF" fillOpacity={0.18} />
          <Circle cx={98} cy={110} r={1.7} fill="#FFFFFF" fillOpacity={0.3} />
          <Circle cx={140} cy={95} r={0.9} fill="#FFFFFF" fillOpacity={0.2} />
        </Pattern>
      </Defs>
      <Rect {...around(vb)} fill={t.c.bg} />
      <Rect {...around(vb)} fill="url(#nightStars)" />
    </G>
  ),
  under: [],
  tile: (t, terrain) => (
    <G>
      <Polygon
        points={hex(S - 3)}
        fill={t.terrain[terrain]}
        stroke={t.terrain[terrain]}
        strokeWidth={4}
        strokeLinejoin="round"
      />
      <G transform={`translate(-7 ${-S * 0.62}) scale(0.58)`}>
        <Path
          d={NIGHT_ICON[terrain]}
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity={0.6}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </G>
    </G>
  ),
  token: (t, n, flash) => {
    const color = flash ? t.c.onAccent : hot(n) ? t.c.accent : '#FFFFFF';
    return (
      <G>
        <Circle cy={4} r={11} fill={flash ? t.c.accent : '#0E121B'} fillOpacity={flash ? 1 : 0.6} />
        {hot(n) && !flash && (
          <Circle cy={4} r={11.5} fill="none" stroke={t.c.accent} strokeWidth={1.6} />
        )}
        <SvgText
          y={8.5}
          fontSize={hot(n) ? 13.5 : 12.5}
          fontFamily={t.fonts.bold}
          fontWeight="bold"
          textAnchor="middle"
          fill={color}
        >
          {String(n)}
        </SvgText>
        {pipsRow(n, 19.5, hot(n) ? t.c.accent : '#FFFFFF', 2.6, 1)}
      </G>
    );
  },
  harbor: (t, a, type, ratio) => {
    const l = harborLabel(type, ratio);
    return (
      <G>
        <Line x1={a.ax} y1={a.ay} x2={a.x} y2={a.y} stroke={t.c.line} strokeWidth={2} />
        <Line x1={a.bx} y1={a.by} x2={a.x} y2={a.y} stroke={t.c.line} strokeWidth={2} />
        <G transform={`translate(${a.x} ${a.y}) scale(${K})`}>
          <Rect
            x={l.generic ? -13 : -17}
            y={-8}
            width={l.generic ? 26 : 34}
            height={16}
            rx={8}
            fill={t.c.panel}
            stroke={t.c.line}
            strokeWidth={1}
          />
          {!l.generic && (
            <G transform="translate(-15 -6) scale(0.5)">
              <ResourceGlyph resource={type as Exclude<HarborType, 'generic'>} />
            </G>
          )}
          <SvgText
            x={l.generic ? 0 : 5}
            y={3.5}
            fontSize={9}
            fontFamily={t.fonts.medium}
            textAnchor="middle"
            fill={t.c.inkSoft}
          >
            {l.text}
          </SvgText>
        </G>
      </G>
    );
  },
  wolf: () => (
    <G>
      <Circle r={15} fill="#FF7A66" fillOpacity={0.16} />
      <Path
        d="M-7 7 L-8 -8 L-3 -3 H3 L8 -8 L7 7 L0 10 Z"
        fill="#0E121B"
        stroke="#FF7A66"
        strokeWidth={1.4}
        strokeLinejoin="round"
      />
      <Circle cx={-3} cy={1} r={1.4} fill="#FF7A66" />
      <Circle cx={3} cy={1} r={1.4} fill="#FF7A66" />
    </G>
  ),
  wolfY: (n) => (n ? -15 : 0),
  pieceScale: 15,
  pieceShadow: false,
  pathWidth: [9, 5.5],
};

export const SKINS: Record<ThemeId, BoardSkin> = { kilim, tabletop, night };
