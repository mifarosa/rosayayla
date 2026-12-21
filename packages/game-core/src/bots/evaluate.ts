// Shared evaluation helpers for bots. Bots only see a PlayerView.

import { pips } from '../board';
import { emptyCounts, hasAtLeast } from '../resources';
import {
  activeEvent,
  costOf,
  currentSeason,
  isVertexOpen,
  legalDairyVertices,
  legalHouseVertices,
  legalMansionVertices,
  piecesLeft,
  topologyOf,
  visiblePoints,
} from '../rules/queries';
import type { CostKey, Resource, ResourceCounts, Seat, Terrain } from '../types';
import { RESOURCES } from '../types';
import type { PlayerView } from '../view-types';

export type ResourceWeights = Record<Resource, number>;

export const DEFAULT_WEIGHTS: ResourceWeights = {
  lumber: 1,
  brick: 1,
  sheep: 0.9,
  wheat: 1.1,
  copper: 1,
};

export function myResources(view: PlayerView): ResourceCounts {
  return view.players[view.me!].resources ?? emptyCounts();
}

export function hexResource(view: PlayerView, h: number): Resource | null {
  const t = view.hexes[h].terrain;
  return t === 'steppe' ? null : view.config.terrainResource[t];
}

/** Expected production weight of a vertex (sum of pips, weighted by resource preference). */
export function vertexValue(
  view: PlayerView,
  v: number,
  weights: ResourceWeights,
  owned?: Set<Resource>,
): number {
  const topo = topologyOf(view);
  let value = 0;
  const seen = new Set<Resource>();
  for (const h of topo.vertices[v].hexes) {
    const r = hexResource(view, h);
    if (!r) continue;
    const blocked = view.wolves.includes(h) ? 0.5 : 1;
    value += pips(view.hexes[h].number) * weights[r] * blocked;
    seen.add(r);
  }
  value += seen.size * 0.8;
  if (owned) for (const r of seen) if (!owned.has(r)) value += 1.5;
  for (const hb of view.harbors) {
    if (topo.edges[hb.edge].vertices.includes(v)) value += hb.type === 'generic' ? 1.2 : 1.6;
  }
  return value;
}

export function terrainPipsAt(view: PlayerView, v: number, terrain: Terrain): number {
  const topo = topologyOf(view);
  let total = 0;
  for (const h of topo.vertices[v].hexes) {
    if (view.hexes[h].terrain === terrain) total += pips(view.hexes[h].number);
  }
  return total;
}

export function ownedResourceTypes(view: PlayerView, seat: Seat): Set<Resource> {
  const topo = topologyOf(view);
  const out = new Set<Resource>();
  view.buildings.forEach((b, v) => {
    if (!b || b.owner !== seat) return;
    for (const h of topo.vertices[v].hexes) {
      const r = hexResource(view, h);
      if (r) out.add(r);
    }
  });
  return out;
}

export interface Goal {
  kind: CostKey;
  /** Vertex (house/mansion/dairy) or edge (path); -1 for dev card. */
  target: number;
  score: number;
  cost: ResourceCounts;
}

export function missingFor(have: ResourceCounts, cost: ResourceCounts): ResourceCounts {
  const m = emptyCounts();
  for (const r of RESOURCES) m[r] = Math.max(0, cost[r] - have[r]);
  return m;
}

export function sumCounts(c: ResourceCounts): number {
  return c.lumber + c.brick + c.sheep + c.wheat + c.copper;
}

/** BFS from the player's network to the best open vertex; returns the first edge to build. */
export function pathTowardBestVertex(
  view: PlayerView,
  seat: Seat,
  weights: ResourceWeights,
  maxDist = 4,
): { edge: number; vertex: number; dist: number; value: number } | null {
  const topo = topologyOf(view);
  const dist = new Map<number, number>();
  const firstEdge = new Map<number, number>();
  const queue: number[] = [];
  for (let v = 0; v < topo.vertices.length; v++) {
    const b = view.buildings[v];
    const mineBuilding = b !== null && b.owner === seat;
    const touchesMine = topo.vertices[v].edges.some((e) => view.paths[e] === seat);
    if (mineBuilding || (touchesMine && b === null)) {
      dist.set(v, 0);
      queue.push(v);
    }
  }
  let best: { edge: number; vertex: number; dist: number; value: number } | null = null;
  const owned = ownedResourceTypes(view, seat);
  for (let qi = 0; qi < queue.length; qi++) {
    const v = queue[qi];
    const d = dist.get(v)!;
    if (d > 0 && isVertexOpen(view, v)) {
      const value = vertexValue(view, v, weights, owned) - 2.2 * d;
      if (!best || value > best.value)
        best = { edge: firstEdge.get(v)!, vertex: v, dist: d, value };
    }
    if (d >= maxDist) continue;
    if (d > 0 && view.buildings[v] !== null) continue;
    for (const e of topo.vertices[v].edges) {
      if (view.paths[e] !== null) continue;
      const [a, b] = topo.edges[e].vertices;
      const w = a === v ? b : a;
      if (dist.has(w)) continue;
      dist.set(w, d + 1);
      firstEdge.set(w, d === 0 ? e : firstEdge.get(v)!);
      queue.push(w);
    }
  }
  return best;
}

export interface GoalWeights {
  resources: ResourceWeights;
  house: number;
  mansion: number;
  dairy: number;
  devCard: number;
  path: number;
}

/** Candidate build goals with a heuristic score. */
export function candidateGoals(view: PlayerView, w: GoalWeights): Goal[] {
  const seat = view.me!;
  const left = piecesLeft(view, seat);
  const goals: Goal[] = [];
  const owned = ownedResourceTypes(view, seat);
  const pointValue = 10;

  if (left.house > 0) {
    const spots = legalHouseVertices(view, seat);
    let bestV = -1;
    let bestVal = -Infinity;
    for (const v of spots) {
      const val = vertexValue(view, v, w.resources, owned);
      if (val > bestVal) {
        bestVal = val;
        bestV = v;
      }
    }
    if (bestV >= 0) {
      goals.push({
        kind: 'house',
        target: bestV,
        score: (pointValue + 0.5 * bestVal) * w.house,
        cost: costOf(view, 'house'),
      });
    } else if (left.path > 0) {
      const route = pathTowardBestVertex(view, seat, w.resources);
      if (route) {
        goals.push({
          kind: 'path',
          target: route.edge,
          score: ((pointValue + 0.5 * route.value) / (route.dist + 0.5)) * w.path,
          cost: costOf(view, 'path'),
        });
      }
    }
  }
  if (left.mansion > 0) {
    let bestV = -1;
    let bestVal = -Infinity;
    for (const v of legalMansionVertices(view, seat)) {
      const val = vertexValue(view, v, w.resources);
      if (val > bestVal) {
        bestVal = val;
        bestV = v;
      }
    }
    if (bestV >= 0) {
      goals.push({
        kind: 'mansion',
        target: bestV,
        score: (pointValue + 0.5 * bestVal) * w.mansion,
        cost: costOf(view, 'mansion'),
      });
    }
  }
  if (left.dairy > 0) {
    let bestV = -1;
    let bestVal = -Infinity;
    for (const v of legalDairyVertices(view, seat)) {
      const pasture = terrainPipsAt(view, v, view.config.dairy.requiredAdjacentTerrain);
      const val = pasture * view.config.dairy.cheesePicks * 0.9 + 4;
      if (val > bestVal) {
        bestVal = val;
        bestV = v;
      }
    }
    if (bestV >= 0) {
      const points = view.config.points.dairy - view.config.points.house;
      goals.push({
        kind: 'dairy',
        target: bestV,
        score: (points * pointValue + bestVal) * w.dairy,
        cost: costOf(view, 'dairy'),
      });
    }
  }
  if (view.devDeckCount > 0) {
    goals.push({
      kind: 'devCard',
      target: -1,
      score: 6 * w.devCard,
      cost: costOf(view, 'devCard'),
    });
  }
  return goals;
}

export function affordable(view: PlayerView, goal: Goal): boolean {
  return hasAtLeast(myResources(view), goal.cost);
}

/** Seat with the highest visible points among opponents (ties: more cards). */
export function leaderOpponent(view: PlayerView): Seat | null {
  let best: Seat | null = null;
  view.players.forEach((p, seat) => {
    if (seat === view.me) return;
    if (
      best === null ||
      p.visiblePoints > view.players[best].visiblePoints ||
      (p.visiblePoints === view.players[best].visiblePoints &&
        p.resourceCount > view.players[best].resourceCount)
    ) {
      best = seat;
    }
  });
  return best;
}

export function seasonHint(view: PlayerView): string {
  return `${currentSeason(view) ?? 'none'}:${activeEvent(view) ?? 'none'}`;
}

export function pointsOf(view: PlayerView, seat: Seat): number {
  return visiblePoints(view, seat);
}
