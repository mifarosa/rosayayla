// Board generation: terrain, number tokens and harbors. Random boards use the
// seeded RNG; the starter board is a fixed, hand-checked layout.

import type { GameConfig } from './config';
import { Rng } from './rng';
import { getTopology, type Topology } from './topology';
import type { Harbor, HarborType, HexTile, Terrain } from './types';
import { TERRAINS } from './types';

export interface BoardData {
  hexes: HexTile[];
  harbors: Harbor[];
}

/** Probability weight ("pips") of a dice sum for two six-sided dice. */
export function pips(n: number | null): number {
  if (n === null) return 0;
  return 6 - Math.abs(7 - n);
}

function expandCounts<T extends string>(
  counts: Partial<Record<T, number>>,
  order: readonly T[],
): T[] {
  const out: T[] = [];
  for (const k of order) for (let i = 0; i < (counts[k] ?? 0); i++) out.push(k);
  return out;
}

function numberList(config: GameConfig): number[] {
  const out: number[] = [];
  const keys = Object.keys(config.board.numberTokens)
    .map(Number)
    .sort((a, b) => a - b);
  for (const n of keys) for (let i = 0; i < config.board.numberTokens[String(n)]; i++) out.push(n);
  return out;
}

const HARBOR_ORDER: readonly HarborType[] = [
  'generic',
  'lumber',
  'brick',
  'sheep',
  'wheat',
  'copper',
];

/** Evenly spaced harbor edges around the coast loop. */
export function harborEdges(topo: Topology, count: number): number[] {
  const n = topo.coast.length;
  if (count === 0 || n === 0) return [];
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    out.push(topo.coast[Math.floor((i * n) / count + n / (2 * count)) % n]);
  }
  return out;
}

export function validateBoard(config: GameConfig, hexes: HexTile[]): string | null {
  const topo = getTopology(config.board.rowLengths);
  if (hexes.length !== topo.hexes.length) return 'hex count mismatch';
  for (const t of TERRAINS) {
    const n = hexes.filter((h) => h.terrain === t).length;
    if (n !== (config.board.terrainCounts[t] ?? 0)) return `terrain count mismatch for ${t}`;
  }
  const nums = hexes
    .map((h) => h.number)
    .filter((n): n is number => n !== null)
    .sort((a, b) => a - b);
  const expected = numberList(config);
  if (nums.join(',') !== expected.join(',')) return 'number tokens mismatch';
  for (let i = 0; i < hexes.length; i++) {
    const h = hexes[i];
    if ((h.terrain === 'steppe') !== (h.number === null)) return 'steppe must have no number';
    if (h.number !== null && config.board.noAdjacentNumbers.includes(h.number)) {
      for (const nb of topo.hexNeighbors[i]) {
        const m = hexes[nb].number;
        if (m !== null && config.board.noAdjacentNumbers.includes(m)) {
          return 'restricted numbers are adjacent';
        }
      }
    }
  }
  return null;
}

export function generateRandomBoard(config: GameConfig, rng: Rng): BoardData {
  const topo = getTopology(config.board.rowLengths);
  const terrains = rng.shuffle(expandCounts<Terrain>(config.board.terrainCounts, TERRAINS));
  if (terrains.length !== topo.hexes.length) {
    throw new Error(
      `terrainCounts (${terrains.length}) do not match board size (${topo.hexes.length})`,
    );
  }
  const numbers = numberList(config);
  const producing = terrains.map((t, i) => (t === 'steppe' ? -1 : i)).filter((i) => i >= 0);
  if (numbers.length !== producing.length) {
    throw new Error('numberTokens count must equal the number of producing hexes');
  }
  const restricted = numbers.filter((n) => config.board.noAdjacentNumbers.includes(n));
  const others = numbers.filter((n) => !config.board.noAdjacentNumbers.includes(n));

  let assignment: (number | null)[] | null = null;
  for (let attempt = 0; attempt < 500 && !assignment; attempt++) {
    const order = rng.shuffle([...producing]);
    const chosen: number[] = [];
    const blocked = new Set<number>();
    for (const h of order) {
      if (chosen.length === restricted.length) break;
      if (blocked.has(h)) continue;
      chosen.push(h);
      blocked.add(h);
      for (const nb of topo.hexNeighbors[h]) blocked.add(nb);
    }
    if (chosen.length < restricted.length) continue;
    const a: (number | null)[] = terrains.map(() => null);
    const red = rng.shuffle([...restricted]);
    chosen.forEach((h, i) => (a[h] = red[i]));
    const rest = rng.shuffle([...others]);
    let k = 0;
    for (const h of producing) if (a[h] === null) a[h] = rest[k++];
    assignment = a;
  }
  if (!assignment) throw new Error('Could not place number tokens');

  const hexes: HexTile[] = terrains.map((terrain, i) => ({ terrain, number: assignment![i] }));
  const harborTypes = rng.shuffle(expandCounts<HarborType>(config.board.harbors, HARBOR_ORDER));
  const edges = harborEdges(topo, harborTypes.length);
  const harbors = edges.map((edge, i) => ({ edge, type: harborTypes[i] }));
  return { hexes, harbors };
}

/**
 * Fixed starter layout for the default 3-4-5-6-5-4-3 board (row by row, top to bottom).
 * Balanced by hand: every resource has a mix of good and weak numbers.
 */
const STARTER_TILES: [Terrain, number | null][] = [
  ['mountain', 10],
  ['pasture', 2],
  ['forest', 9],
  ['field', 9],
  ['clay', 6],
  ['pasture', 4],
  ['clay', 10],
  ['field', 9],
  ['forest', 11],
  ['steppe', null],
  ['forest', 3],
  ['mountain', 8],
  ['forest', 8],
  ['clay', 3],
  ['field', 4],
  ['mountain', 5],
  ['pasture', 10],
  ['field', 11],
  ['pasture', 5],
  ['mountain', 6],
  ['pasture', 12],
  ['steppe', null],
  ['clay', 4],
  ['forest', 2],
  ['clay', 11],
  ['field', 3],
  ['mountain', 12],
  ['forest', 6],
  ['clay', 5],
  ['pasture', 8],
];

const STARTER_HARBORS: HarborType[] = [
  'generic',
  'sheep',
  'generic',
  'lumber',
  'brick',
  'generic',
  'wheat',
  'generic',
  'copper',
  'sheep',
  'generic',
];

export function isDefaultLayout(config: GameConfig): boolean {
  return config.board.rowLengths.join('-') === '3-4-5-6-5-4-3';
}

export function starterBoard(config: GameConfig): BoardData {
  if (!isDefaultLayout(config)) {
    throw new Error('The starter board is only defined for the default layout');
  }
  const topo = getTopology(config.board.rowLengths);
  const hexes = STARTER_TILES.map(([terrain, number]) => ({ terrain, number }));
  const edges = harborEdges(topo, STARTER_HARBORS.length);
  return { hexes, harbors: edges.map((edge, i) => ({ edge, type: STARTER_HARBORS[i] })) };
}
