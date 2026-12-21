import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CONFIG,
  generateRandomBoard,
  getTopology,
  Rng,
  starterBoard,
  validateBoard,
  createGame,
} from '../src/index';

describe('topology', () => {
  const t = getTopology(DEFAULT_CONFIG.board.rowLengths);
  it('has 30 hexes in rows 3-4-5-6-5-4-3', () => {
    expect(t.hexes).toHaveLength(30);
    const rows = new Map<number, number>();
    for (const h of t.hexes) rows.set(h.r, (rows.get(h.r) ?? 0) + 1);
    expect([...rows.entries()].sort((a, b) => a[0] - b[0]).map((x) => x[1])).toEqual([
      3, 4, 5, 6, 5, 4, 3,
    ]);
  });
  it('derives vertices, edges and a closed coast loop', () => {
    expect(t.vertices).toHaveLength(80);
    expect(t.edges).toHaveLength(109);
    expect(t.coast).toHaveLength(38);
    for (let i = 0; i < t.coast.length; i++) {
      const a = t.edges[t.coast[i]].vertices;
      const b = t.edges[t.coast[(i + 1) % t.coast.length]].vertices;
      expect(a.some((v) => b.includes(v))).toBe(true);
    }
    for (const v of t.vertices) expect(v.hexes.length).toBeGreaterThanOrEqual(1);
  });
  it('supports other layouts', () => {
    const small = getTopology([3, 4, 5, 4, 3]);
    expect(small.hexes).toHaveLength(19);
    expect(small.vertices).toHaveLength(54);
    expect(small.edges).toHaveLength(72);
  });
});

describe('board generation', () => {
  it('generates valid random boards for many seeds', () => {
    for (let i = 0; i < 300; i++) {
      const b = generateRandomBoard(DEFAULT_CONFIG, new Rng(i * 7919));
      expect(validateBoard(DEFAULT_CONFIG, b.hexes)).toBeNull();
      expect(b.harbors).toHaveLength(11);
    }
  });
  it('starter board is valid and fixed', () => {
    const b = starterBoard(DEFAULT_CONFIG);
    expect(validateBoard(DEFAULT_CONFIG, b.hexes)).toBeNull();
    expect(starterBoard(DEFAULT_CONFIG)).toEqual(b);
  });
  it('has 11 harbors: 5 generic and 6 special, on coast edges without shared corners', () => {
    const t = getTopology(DEFAULT_CONFIG.board.rowLengths);
    const b = starterBoard(DEFAULT_CONFIG);
    const types = b.harbors.map((h) => h.type);
    expect(types.filter((x) => x === 'generic')).toHaveLength(5);
    expect(types.filter((x) => x === 'sheep')).toHaveLength(2);
    for (const r of ['lumber', 'brick', 'wheat', 'copper'])
      expect(types.filter((x) => x === r)).toHaveLength(1);
    const corners = b.harbors.flatMap((h) => t.edges[h.edge].vertices);
    expect(new Set(corners).size).toBe(corners.length);
    for (const h of b.harbors) expect(t.edges[h.edge].hexes).toHaveLength(1);
  });
  it('same seed gives the same board', () => {
    const p = ['a', 'b', 'c'].map((id) => ({ id, name: id }));
    const g1 = createGame({ players: p, mode: 'full', seed: 42 });
    const g2 = createGame({ players: p, mode: 'full', seed: 42 });
    const g3 = createGame({ players: p, mode: 'full', seed: 43 });
    expect(g1.hexes).toEqual(g2.hexes);
    expect(g1.harbors).toEqual(g2.harbors);
    expect(g1.hexes).not.toEqual(g3.hexes);
  });
  it('wolf starts on a steppe', () => {
    const g = createGame({
      players: ['a', 'b', 'c'].map((id) => ({ id, name: id })),
      mode: 'basic',
      seed: 1,
    });
    expect(g.hexes[g.wolves[0]].terrain).toBe('steppe');
  });
});
