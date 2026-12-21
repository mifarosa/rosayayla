import type { PlayerView } from '@rosayayla/game-core';

export interface ScoreRow {
  seat: number;
  name: string;
  house: number;
  mansion: number;
  dairy: number;
  longestPath: boolean;
  strongestFold: boolean;
  visible: number;
  hidden: number;
  total: number;
}

/** Score breakdown from a view (hidden points only known for the viewer or after the game). */
export function scoreRows(view: PlayerView): ScoreRow[] {
  return view.players
    .map((p, seat) => {
      const c = { house: 0, mansion: 0, dairy: 0 };
      for (const b of view.buildings) if (b && b.owner === seat) c[b.type]++;
      const total = p.totalPoints ?? p.visiblePoints;
      return {
        seat,
        name: p.name,
        ...c,
        longestPath: view.awards.longestPath === seat,
        strongestFold: view.awards.strongestFold === seat,
        visible: p.visiblePoints,
        hidden: total - p.visiblePoints,
        total,
      };
    })
    .sort((a, b) => b.total - a.total || a.seat - b.seat);
}
