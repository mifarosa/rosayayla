import {
  applyAction,
  createGame,
  getLegalActions,
  getTopology,
  emptyCounts,
  type Action,
  type CreateGameOptions,
  type GameEvent,
  type GameState,
  type ResourceCounts,
  type Terrain,
} from '../src/index';

export const IDS = ['a', 'b', 'c', 'd'];

export function newGame(overrides: Partial<CreateGameOptions> = {}): GameState {
  return createGame({
    players: IDS.slice(0, 4).map((id) => ({ id, name: id.toUpperCase() })),
    mode: 'full',
    seed: 'test',
    board: 'starter',
    ...overrides,
  });
}

/** Applies an action and throws on failure. */
export function act(state: GameState, action: Action): { state: GameState; events: GameEvent[] } {
  const res = applyAction(state, action);
  if (!res.ok) throw new Error(`Action failed: ${res.error} ${JSON.stringify(action)}`);
  return { state: res.state, events: res.events };
}

export function expectFail(state: GameState, action: Action): string {
  const res = applyAction(state, action);
  if (res.ok) throw new Error(`Expected failure for ${JSON.stringify(action)}`);
  return res.error;
}

/** Runs the setup phase choosing the first legal option each time. */
export function finishSetup(state: GameState): GameState {
  let s = state;
  while (s.phase === 'setup') {
    const id = s.players[s.current].id;
    const legal = getLegalActions(s, id);
    s = act(s, legal[0]).state;
  }
  return s;
}

/** A game in the main phase with an empty board (no buildings, no paths, no cards). */
export function cleanMainState(overrides: Partial<CreateGameOptions> = {}): GameState {
  const s = structuredClone(finishSetup(newGame(overrides)));
  s.buildings = s.buildings.map(() => null);
  s.paths = s.paths.map(() => null);
  for (const p of s.players) p.resources = emptyCounts();
  s.bank = { lumber: 24, brick: 24, sheep: 24, wheat: 24, copper: 24 };
  s.pending = [];
  s.awards = { longestPath: null, strongestFold: null };
  if (s.seasonState) {
    s.seasonState.event = null;
    s.seasonState.headman = null;
    s.seasonState.blockedHexes = [];
  }
  for (const p of s.players) p.freePathsSeason = 0;
  s.wolves = [s.wolves[0]];
  return s;
}

export function topo(state: GameState) {
  return getTopology(state.config.board.rowLengths);
}

export function hexOf(state: GameState, terrain: Terrain, nth = 0): number {
  const list = state.hexes.map((h, i) => (h.terrain === terrain ? i : -1)).filter((i) => i >= 0);
  return list[nth];
}

/** A vertex of hex h whose other hexes do not share h's number (so only h produces). */
export function isolatedVertex(state: GameState, h: number): number {
  const t = topo(state);
  const num = state.hexes[h].number;
  for (const v of t.hexVertices[h]) {
    const others = t.vertices[v].hexes.filter((x) => x !== h);
    if (others.every((x) => state.hexes[x].number !== num && !state.wolves.includes(x))) return v;
  }
  throw new Error('no isolated vertex');
}

/** Finds an RNG state for which rolling gives `sum`, then rolls. */
export function rollTo(state: GameState, sum: number): { state: GameState; events: GameEvent[] } {
  for (let k = 1; k < 100000; k++) {
    const s = { ...state, rng: k };
    const res = applyAction(s, { player: s.players[s.current].id, type: 'rollDice' });
    if (res.ok && res.state.dice && res.state.dice[0] + res.state.dice[1] === sum) {
      return { state: res.state, events: res.events };
    }
  }
  throw new Error('cannot roll ' + sum);
}

export function counts(partial: Partial<ResourceCounts> = {}): ResourceCounts {
  return { ...emptyCounts(), ...partial };
}

export function gainsOf(events: GameEvent[], seat: number): ResourceCounts {
  const e = events.find((x) => x.type === 'produced');
  if (!e || e.type !== 'produced') return emptyCounts();
  return e.gains[seat];
}

export function setSeason(state: GameState, season: 'spring' | 'summer' | 'autumn' | 'winter') {
  state.seasonState = {
    index: 0,
    season,
    event: null,
    blockedHexes: [],
    headman: null,
    imece: state.players.map(() => 0),
  };
}

/** Moves the wolf to a hex that does not interfere (the other steppe). */
export function parkWolf(state: GameState, avoid: number[] = []): void {
  const steppes = state.hexes
    .map((h, i) => (h.terrain === 'steppe' ? i : -1))
    .filter((i) => i >= 0);
  state.wolves = [steppes.find((x) => !avoid.includes(x)) ?? steppes[0]];
}

/** A connected chain of n edges starting from vertex `start`, avoiding given vertices. */
export function chainFrom(
  state: GameState,
  start: number,
  n: number,
): { edges: number[]; vertices: number[] } {
  const t = topo(state);
  const dfs = (
    v: number,
    usedV: number[],
    edges: number[],
  ): { edges: number[]; vertices: number[] } | null => {
    if (edges.length === n) return { edges, vertices: usedV };
    for (const e of t.vertices[v].edges) {
      const [a, b] = t.edges[e].vertices;
      const w = a === v ? b : a;
      if (usedV.includes(w)) continue;
      const r = dfs(w, [...usedV, w], [...edges, e]);
      if (r) return r;
    }
    return null;
  };
  const r = dfs(start, [start], []);
  if (!r) throw new Error('no chain');
  return r;
}
