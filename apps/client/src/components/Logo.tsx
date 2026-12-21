// RosaYayla emblem: a kilim diamond framing a highland with a rose rising like a sun.
// Drawn in a 100x100 box; reused for app icons and the splash screen.

import React from 'react';
import { Circle, G, Path, Polygon, Rect } from 'react-native-svg';

export function Logo({ background = true }: { background?: boolean }) {
  return (
    <G>
      {background && <Rect x={0} y={0} width={100} height={100} rx={22} fill="#8E2C1F" />}
      <Polygon points="50,6 94,50 50,94 6,50" fill="#F4E9D8" stroke="#D9A43B" strokeWidth={3} />
      <Polygon
        points="50,14 86,50 50,86 14,50"
        fill="none"
        stroke="#2E4A6B"
        strokeWidth={1.5}
        strokeDasharray="3 3"
      />
      {/* Highland */}
      <Path d="M 20 60 L 36 42 L 46 52 L 58 36 L 80 60 Z" fill="#6F7A3A" />
      <Path d="M 52 44 L 58 36 L 64 44 Z" fill="#FFFDF8" />
      <Path d="M 22 62 Q 50 54 78 62 L 50 84 Z" fill="#9DBF6B" />
      {/* Rose sun */}
      <G transform="translate(50 30)">
        <Circle r={11} fill="#C0392B" />
        <Path d="M -7 -2 Q 0 -12 7 -2 Q 0 4 -7 -2 Z" fill="#8E2C1F" />
        <Path d="M -5 3 Q 0 -5 5 3 Q 0 7 -5 3 Z" fill="#E0644F" />
        <Circle r={2.4} fill="#6B1F15" />
      </G>
      {/* Kilim corner hooks */}
      {[
        [50, 6],
        [94, 50],
        [50, 94],
        [6, 50],
      ].map(([x, y], i) => (
        <Polygon
          key={i}
          points={`${x},${y - 4} ${x + 4},${y} ${x},${y + 4} ${x - 4},${y}`}
          fill="#2E4A6B"
        />
      ))}
    </G>
  );
}
