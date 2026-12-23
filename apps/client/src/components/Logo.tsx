// RosaYayla emblem: the highland as one raised game tile, with a rose rising like a sun.
// Drawn in a 100x100 box. Keep in sync with assets/logo.svg (app icons and splash).

import React from 'react';
import { Circle, ClipPath, Defs, G, Line, Path, Polygon, Rect } from 'react-native-svg';

const TILE = '50,10 84.6,30 84.6,70 50,90 15.4,70 15.4,30';
const SHADOW = '50,14 84.6,34 84.6,74 50,94 15.4,74 15.4,34';
const INNER = '50,13.5 81.6,31.8 81.6,68.3 50,86.5 18.4,68.3 18.4,31.7';
const BEVEL = '50,11.5 83.3,30.8 83.3,69.3 50,88.5 16.7,69.3 16.7,30.7';

/** `background` adds the wooden app-icon square behind the tile. */
export function Logo({ background = false }: { background?: boolean }) {
  return (
    <G>
      {background && (
        <G>
          <Rect x={0} y={0} width={100} height={100} rx={22} fill="#6E4B2E" />
          <Line
            x1={15}
            y1={0}
            x2={15}
            y2={100}
            stroke="#000"
            strokeOpacity={0.12}
            strokeWidth={2}
          />
          <Line
            x1={48}
            y1={0}
            x2={48}
            y2={100}
            stroke="#FFF"
            strokeOpacity={0.12}
            strokeWidth={2}
          />
          <Line
            x1={79}
            y1={0}
            x2={79}
            y2={100}
            stroke="#000"
            strokeOpacity={0.12}
            strokeWidth={2}
          />
        </G>
      )}
      <Defs>
        <ClipPath id="rosaLogoTile">
          <Polygon points={INNER} />
        </ClipPath>
      </Defs>
      <Polygon points={SHADOW} fill="#1E140C" fillOpacity={0.45} />
      <Polygon points={TILE} fill="#8CC05A" />
      <G clipPath="url(#rosaLogoTile)">
        <Rect x={0} y={0} width={100} height={100} fill="#F6EBD3" />
        <Path d="M8 66 L32 38 L44 50 L60 30 L92 66Z" fill="#6B645A" />
        <Path d="M54 37 L60 30 L66 37 L62 35 L60 38 L57 35Z" fill="#FFFFFF" />
        <Path d="M8 62 Q50 50 92 62 L92 100 L8 100Z" fill="#8CC05A" />
        <Path d="M8 74 Q50 64 92 74 L92 100 L8 100Z" fill="#6FA048" />
        <Path
          d="M24 70 L29 60 L34 70Z M33 72 L38 61 L43 72Z M66 71 L71 61 L76 71Z"
          fill="#24502A"
        />
      </G>
      <Polygon points={BEVEL} fill="none" stroke="#FFFFFF" strokeOpacity={0.35} strokeWidth={2} />
      <Polygon points={TILE} fill="none" stroke="#2E1E12" strokeOpacity={0.5} strokeWidth={1.5} />
      {/* Rose sun */}
      <G transform="translate(50 29) scale(0.955)">
        <Circle r={11} fill="#D63B2B" />
        <Path d="M-7.5 -1 Q0 -13 7.5 -1 Q0 5 -7.5 -1Z" fill="#8E1E14" />
        <Path d="M-5 3.5 Q0 -5 5 3.5 Q0 8 -5 3.5Z" fill="#F07A63" />
        <Circle r={2.3} fill="#8E1E14" />
      </G>
    </G>
  );
}
