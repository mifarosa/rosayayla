import { describe, expect, it } from 'vitest';
import { createGame, DEFAULT_CONFIG, getPlayerView, getTopology } from '@rosayayla/game-core';
import {
  boardToContainer,
  boardViewBox,
  containerToBoard,
  nearestTarget,
  targetPosition,
  type Target,
} from '../src/game/geometry';
import { scoreRows } from '../src/game/score';
import { eventText } from '../src/game/logText';

const topo = getTopology(DEFAULT_CONFIG.board.rowLengths);

describe('geometry', () => {
  it('round-trips container <-> board coordinates under pan/zoom', () => {
    const vb = boardViewBox(topo);
    const t = { scale: 1.7, tx: -40, ty: 25 };
    for (const [x, y] of [
      [0, 0],
      [120, -80],
      [-200, 150],
    ]) {
      const c = boardToContainer(x, y, 390, 600, vb, t);
      const b = containerToBoard(c.x, c.y, 390, 600, vb, t);
      expect(b.x).toBeCloseTo(x, 6);
      expect(b.y).toBeCloseTo(y, 6);
    }
  });

  it('picks the nearest target and ignores far taps', () => {
    const targets: Target[] = [
      { kind: 'vertex', id: 3 },
      { kind: 'vertex', id: 10 },
      { kind: 'edge', id: 5 },
    ];
    const p = targetPosition(topo, targets[1]);
    expect(nearestTarget(topo, targets, p.x + 2, p.y - 2)).toEqual(targets[1]);
    expect(nearestTarget(topo, targets, p.x + 5000, p.y)).toBeNull();
  });
});

describe('score and log helpers', () => {
  const state = createGame({
    players: [
      { id: 'you', name: 'Sen' },
      { id: 'b1', name: 'Bot' },
      { id: 'b2', name: 'Bot 2' },
    ],
    mode: 'basic',
    seed: 'ui',
    board: 'starter',
  });
  const view = getPlayerView(state, 'you');

  it('builds one score row per player', () => {
    const rows = scoreRows(view);
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.total === 0)).toBe(true);
  });

  it('renders Turkish log lines for events', () => {
    expect(eventText({ type: 'gameStarted' }, view)).toBeTruthy();
  });
});
