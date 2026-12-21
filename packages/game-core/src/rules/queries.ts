// Read-only rule queries. They accept either the full GameState or a
// PlayerView so the same logic serves the engine, the UI and the bots
// (bots only ever see a PlayerView, which keeps them honest).

import { toCounts, totalCount, hasAtLeast } from '../resources';
import { getTopology, type Topology } from '../topology';
import type {
  AwardType,
  CostKey,
  DevCardType,
  EventCardType,
  GameState,
  PendingItem,
  PlayerId,
  Resource,
  ResourceCounts,
  Season,
  Seat,
  Terrain,
} from '../types';
import { VP_CARDS } from '../types';
import type { PlayerView, PublicPlayer } from '../view-types';

export type RulesView = GameState | PlayerView;
type AnyPlayer = GameState['players'][number] | PublicPlayer;

export function topologyOf(s: Pick<RulesView, 'config'>): Topology {
  return getTopology(s.config.board.rowLengths);
}

export function seatOf(s: RulesView, id: PlayerId): Seat {
  return (s.players as AnyPlayer[]).findIndex((p) => p.id === id);
}

export function playerIdOf(s: RulesView, seat: Seat): PlayerId {
  return s.players[seat].id;
}

export function handSize(s: RulesView, seat: Seat): number {
  const p = s.players[seat] as AnyPlayer;
  if (p.resources) return totalCount(p.resources);
  return (p as PublicPlayer).resourceCount;
}

/** Own resources (always known to the engine and to the viewing player). */
export function resourcesOf(s: RulesView, seat: Seat): ResourceCounts {
  const r = (s.players[seat] as AnyPlayer).resources;
  if (!r) throw new Error('resources hidden');
  return r;
}

export function devDeckSize(s: RulesView): number {
  return 'devDeck' in s ? s.devDeck.length : s.devDeckCount;
}

export function currentSeason(s: RulesView): Season | null {
  if (s.mode !== 'full' || !s.seasonState) return null;
  return s.seasonState.season;
}

export function activeEvent(s: RulesView): EventCardType | null {
  if (s.mode !== 'full' || !s.seasonState) return null;
  return s.seasonState.event;
}

export function isWinterPricing(s: RulesView): boolean {
  return currentSeason(s) === s.config.seasons.costSeason;
}

export function costOf(s: RulesView, key: CostKey): ResourceCounts {
  if (isWinterPricing(s)) {
    const w = s.config.winterCosts[key];
    if (w) return toCounts(w);
  }
  return toCounts(s.config.costs[key]);
}

export function canAfford(s: RulesView, seat: Seat, key: CostKey): boolean {
  return hasAtLeast(resourcesOf(s, seat), costOf(s, key));
}

export interface PieceCounts {
  path: number;
  house: number;
  mansion: number;
  dairy: number;
}

export function piecesUsed(s: RulesView, seat: Seat): PieceCounts {
  const c: PieceCounts = { path: 0, house: 0, mansion: 0, dairy: 0 };
  for (const b of s.buildings) if (b && b.owner === seat) c[b.type]++;
  for (const p of s.paths) if (p === seat) c.path++;
  return c;
}

export function piecesLeft(s: RulesView, seat: Seat): PieceCounts {
  const used = piecesUsed(s, seat);
  const lim = s.config.pieceLimits;
  return {
    path: lim.path - used.path,
    house: lim.house - used.house,
    mansion: lim.mansion - used.mansion,
    dairy: lim.dairy - used.dairy,
  };
}

/** Distance rule: the vertex and all its neighbors are empty. */
export function isVertexOpen(s: RulesView, v: number): boolean {
  if (s.buildings[v]) return false;
  const topo = topologyOf(s);
  for (const n of topo.vertices[v].neighbors) if (s.buildings[n]) return false;
  return true;
}

export function legalSetupHouseVertices(s: RulesView): number[] {
  const out: number[] = [];
  for (let v = 0; v < s.buildings.length; v++) if (isVertexOpen(s, v)) out.push(v);
  return out;
}

export function legalSetupPathEdges(s: RulesView): number[] {
  if (!s.setup || s.setup.lastHouse === null) return [];
  const topo = topologyOf(s);
  return topo.vertices[s.setup.lastHouse].edges.filter((e) => s.paths[e] === null);
}

export function legalHouseVertices(s: RulesView, seat: Seat): number[] {
  const topo = topologyOf(s);
  const out: number[] = [];
  for (let v = 0; v < topo.vertices.length; v++) {
    if (!isVertexOpen(s, v)) continue;
    if (topo.vertices[v].edges.some((e) => s.paths[e] === seat)) out.push(v);
  }
  return out;
}

/** A vertex from which `seat` may extend a path. */
function canExtendFrom(s: RulesView, seat: Seat, v: number, viaEdge: number): boolean {
  const b = s.buildings[v];
  if (b) return b.owner === seat;
  const topo = topologyOf(s);
  return topo.vertices[v].edges.some((e) => e !== viaEdge && s.paths[e] === seat);
}

export function isLegalPathEdge(s: RulesView, seat: Seat, e: number): boolean {
  if (s.paths[e] !== null) return false;
  const [a, b] = topologyOf(s).edges[e].vertices;
  return canExtendFrom(s, seat, a, e) || canExtendFrom(s, seat, b, e);
}

export function legalPathEdges(s: RulesView, seat: Seat): number[] {
  const out: number[] = [];
  for (let e = 0; e < s.paths.length; e++) if (isLegalPathEdge(s, seat, e)) out.push(e);
  return out;
}

export function vertexTouchesTerrain(s: RulesView, v: number, terrain: Terrain): boolean {
  return topologyOf(s).vertices[v].hexes.some((h) => s.hexes[h].terrain === terrain);
}

export function legalMansionVertices(s: RulesView, seat: Seat): number[] {
  const out: number[] = [];
  s.buildings.forEach((b, v) => {
    if (b && b.owner === seat && b.type === 'house') out.push(v);
  });
  return out;
}

export function legalDairyVertices(s: RulesView, seat: Seat): number[] {
  return legalMansionVertices(s, seat).filter((v) =>
    vertexTouchesTerrain(s, v, s.config.dairy.requiredAdjacentTerrain),
  );
}

export function hasFreePath(s: RulesView, seat: Seat): boolean {
  const p = s.players[seat];
  return p.freePathsTurn > 0 || p.freePathsSeason > 0;
}

export function canBuildPath(s: RulesView, seat: Seat): boolean {
  return piecesLeft(s, seat).path > 0 && (hasFreePath(s, seat) || canAfford(s, seat, 'path'));
}

// ---------------------------------------------------------------------------
// Trading
// ---------------------------------------------------------------------------

export function harborTypesOf(s: RulesView, seat: Seat): Set<string> {
  const topo = topologyOf(s);
  const out = new Set<string>();
  for (const h of s.harbors) {
    for (const v of topo.edges[h.edge].vertices) {
      const b = s.buildings[v];
      if (b && b.owner === seat) out.add(h.type);
    }
  }
  return out;
}

export function bankTradeRatio(s: RulesView, seat: Seat, give: Resource): number {
  let ratio = s.config.bankTradeRatio;
  const ev = activeEvent(s);
  if (ev === 'fair') ratio = Math.min(ratio, s.config.events.fairRatio);
  if (ev === 'headman' && s.seasonState?.headman === seat) {
    ratio = Math.min(ratio, s.config.events.headman.ratio);
  }
  const harbors = harborTypesOf(s, seat);
  if (harbors.has('generic')) ratio = Math.min(ratio, s.config.harborRatio.generic);
  if (harbors.has(give)) ratio = Math.min(ratio, s.config.harborRatio.special);
  return ratio;
}

export function ownsDairy(s: RulesView, seat: Seat): boolean {
  return s.buildings.some((b) => b !== null && b.owner === seat && b.type === 'dairy');
}

// ---------------------------------------------------------------------------
// Points and awards
// ---------------------------------------------------------------------------

export function visiblePoints(s: RulesView, seat: Seat): number {
  const pts = s.config.points;
  let total = 0;
  for (const b of s.buildings) if (b && b.owner === seat) total += pts[b.type];
  if (s.awards.longestPath === seat) total += pts.longestPath;
  if (s.awards.strongestFold === seat) total += pts.strongestFold;
  return total;
}

export function countVpCards(cards: readonly DevCardType[]): number {
  return cards.filter((c) => VP_CARDS.includes(c)).length;
}

/** Hidden points; only available for players whose dev cards are known. */
export function hiddenPoints(s: RulesView, seat: Seat): number | null {
  const p = s.players[seat] as AnyPlayer;
  if (!p.devCards || !p.newDevCards) return null;
  return (countVpCards(p.devCards) + countVpCards(p.newDevCards)) * s.config.points.vpCard;
}

export function totalPoints(s: RulesView, seat: Seat): number | null {
  const h = hiddenPoints(s, seat);
  return h === null ? null : visiblePoints(s, seat) + h;
}

/** Longest continuous path of a seat. Opponent buildings break the path. */
export function longestPathLength(s: RulesView, seat: Seat): number {
  const topo = topologyOf(s);
  const owned: number[] = [];
  for (let e = 0; e < s.paths.length; e++) if (s.paths[e] === seat) owned.push(e);
  if (owned.length === 0) return 0;
  const used = new Uint8Array(s.paths.length);
  const blocked = (v: number) => {
    const b = s.buildings[v];
    return b !== null && b.owner !== seat;
  };
  const dfs = (v: number): number => {
    let best = 0;
    for (const e of topo.vertices[v].edges) {
      if (used[e] || s.paths[e] !== seat) continue;
      used[e] = 1;
      const [a, b] = topo.edges[e].vertices;
      const w = a === v ? b : a;
      const len = 1 + (blocked(w) ? 0 : dfs(w));
      used[e] = 0;
      if (len > best) best = len;
    }
    return best;
  };
  let best = 0;
  const starts = new Set<number>();
  for (const e of owned) for (const v of topo.edges[e].vertices) starts.add(v);
  for (const v of starts) {
    best = Math.max(best, dfs(v));
    if (best === owned.length) break;
  }
  return best;
}

/** Computes the new holder of an award given per-seat scores; ties keep the current holder. */
export function resolveAward(scores: number[], holder: Seat | null, min: number): Seat | null {
  const max = Math.max(...scores);
  if (max < min) return null;
  if (holder !== null && scores[holder] === max) return holder;
  const leaders = scores.map((v, i) => (v === max ? i : -1)).filter((i) => i >= 0);
  return leaders.length === 1 ? leaders[0] : null;
}

export function awardScores(s: RulesView, award: AwardType): number[] {
  return s.players.map((p, seat) =>
    award === 'longestPath' ? longestPathLength(s, seat) : p.playedDogs,
  );
}

// ---------------------------------------------------------------------------
// Wolf
// ---------------------------------------------------------------------------

export function legalWolfHexes(s: RulesView, _wolfIndex: number): number[] {
  const out: number[] = [];
  for (let h = 0; h < s.hexes.length; h++) if (!s.wolves.includes(h)) out.push(h);
  return out;
}

export function stealCandidates(s: RulesView, hex: number, thief: Seat): Seat[] {
  const topo = topologyOf(s);
  const out = new Set<Seat>();
  for (const v of topo.hexVertices[hex]) {
    const b = s.buildings[v];
    if (b && b.owner !== thief && handSize(s, b.owner) > 0) out.add(b.owner);
  }
  return [...out].sort((a, b) => a - b);
}

// ---------------------------------------------------------------------------
// Pending decisions
// ---------------------------------------------------------------------------

/** Pending items that can be resolved right now (discards and picks run in parallel). */
export function activePending(s: RulesView): PendingItem[] {
  if (s.pending.length === 0) return [];
  const head = s.pending[0];
  if (head.kind !== 'discard' && head.kind !== 'pick') return [head];
  const out: PendingItem[] = [];
  for (const p of s.pending) {
    if (p.kind !== head.kind) break;
    out.push(p);
  }
  return out;
}

export function activePendingFor(s: RulesView, seat: Seat): PendingItem | null {
  return activePending(s).find((p) => p.seat === seat) ?? null;
}

/** Seats the game is currently waiting on. */
export function waitingSeats(s: RulesView): Seat[] {
  if (s.phase === 'gameOver') return [];
  const active = activePending(s);
  if (active.length > 0) return [...new Set(active.map((p) => p.seat))];
  if (s.tradeOffer) {
    return s.tradeOffer.to.filter((t) => !s.tradeOffer!.rejected.includes(t));
  }
  return [s.current];
}

export function playableDevCards(s: RulesView, seat: Seat): DevCardType[] {
  const p = s.players[seat] as AnyPlayer;
  if (!p.devCards) return [];
  return [...new Set(p.devCards.filter((c) => !VP_CARDS.includes(c)))];
}

export function canPlayDevCardNow(s: RulesView, seat: Seat): boolean {
  return (
    seat === s.current &&
    (s.phase === 'roll' || s.phase === 'main') &&
    s.devCardsPlayedThisTurn < s.config.maxDevCardsPerTurn &&
    s.pending.length === 0 &&
    s.tradeOffer === null
  );
}
