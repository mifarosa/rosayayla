// Parametrized heuristic bot. All strategies and difficulty levels are
// profiles of this single decision procedure. Bots only see a PlayerView and
// derive their randomness from (seed, step, seat), so they are deterministic.

import { pips } from '../board';
import { legalFountainHexes } from '../engine';
import { emptyCounts, hasAtLeast, toCounts } from '../resources';
import { Rng } from '../rng';
import {
  activeEvent,
  activePendingFor,
  bankTradeRatio,
  canPlayDevCardNow,
  costOf,
  legalPathEdges,
  legalSetupHouseVertices,
  legalSetupPathEdges,
  legalWolfHexes,
  longestPathLength,
  ownsDairy,
  piecesLeft,
  stealCandidates,
  topologyOf,
} from '../rules/queries';
import type { Action, Resource, ResourceCounts, Seat } from '../types';
import { RESOURCES } from '../types';
import type { PlayerView } from '../view-types';
import {
  affordable,
  candidateGoals,
  leaderOpponent,
  missingFor,
  myResources,
  ownedResourceTypes,
  sumCounts,
  vertexValue,
  type Goal,
  type GoalWeights,
} from './evaluate';

export interface BotProfile {
  /** Probability of taking a random (but sensible) action instead of the best one. */
  noise: number;
  /** Setup: choose uniformly among the best K vertices. */
  setupTopK: number;
  weights: GoalWeights;
  /** Make player-to-player offers. */
  offerTrades: boolean;
  maxOffersPerTurn: number;
  /** How picky the bot is when answering offers: 'any' accepts useful-looking offers. */
  tradeAcceptance: 'random' | 'fair' | 'strict';
  /** Wolf targets the leader and avoids own hexes. */
  smartWolf: boolean;
  /** Builds extra paths to chase the longest path award. */
  chaseLongestPath: boolean;
  contributeImece: boolean;
}

const BASE_WEIGHTS: GoalWeights = {
  resources: { lumber: 1, brick: 1, sheep: 0.9, wheat: 1.1, copper: 1 },
  house: 1,
  mansion: 1,
  dairy: 0.6,
  devCard: 1,
  path: 1,
};

export const PROFILES = {
  greedy: {
    noise: 0,
    setupTopK: 1,
    weights: BASE_WEIGHTS,
    offerTrades: true,
    maxOffersPerTurn: 1,
    tradeAcceptance: 'fair',
    smartWolf: true,
    chaseLongestPath: false,
    contributeImece: true,
  },
  dairyFocused: {
    noise: 0,
    setupTopK: 1,
    weights: {
      ...BASE_WEIGHTS,
      resources: { lumber: 0.9, brick: 0.9, sheep: 1.6, wheat: 1.25, copper: 0.8 },
      dairy: 2.6,
      mansion: 0.7,
    },
    offerTrades: true,
    maxOffersPerTurn: 1,
    tradeAcceptance: 'fair',
    smartWolf: true,
    chaseLongestPath: false,
    contributeImece: true,
  },
  easy: {
    noise: 0.3,
    setupTopK: 8,
    weights: { ...BASE_WEIGHTS, devCard: 0.6 },
    offerTrades: false,
    maxOffersPerTurn: 0,
    tradeAcceptance: 'random',
    smartWolf: false,
    chaseLongestPath: false,
    contributeImece: false,
  },
  normal: {
    noise: 0.06,
    setupTopK: 3,
    weights: BASE_WEIGHTS,
    offerTrades: true,
    maxOffersPerTurn: 1,
    tradeAcceptance: 'fair',
    smartWolf: true,
    chaseLongestPath: false,
    contributeImece: true,
  },
  hard: {
    noise: 0,
    setupTopK: 1,
    weights: { ...BASE_WEIGHTS, dairy: 0.9, devCard: 1.15 },
    offerTrades: true,
    maxOffersPerTurn: 2,
    tradeAcceptance: 'strict',
    smartWolf: true,
    chaseLongestPath: true,
    contributeImece: true,
  },
} satisfies Record<string, BotProfile>;

// ---------------------------------------------------------------------------

function bestGoal(view: PlayerView, profile: BotProfile): Goal | null {
  const goals = candidateGoals(view, profile.weights);
  const have = myResources(view);
  let best: Goal | null = null;
  let bestScore = -Infinity;
  for (const g of goals) {
    const missing = sumCounts(missingFor(have, g.cost));
    const s = g.score / (1 + missing * 1.4);
    if (s > bestScore) {
      bestScore = s;
      best = g;
    }
  }
  return best;
}

/** Resources beyond what the goal needs. */
function surplus(have: ResourceCounts, goal: Goal | null): ResourceCounts {
  const s = { ...have };
  if (goal) for (const r of RESOURCES) s[r] = Math.max(0, have[r] - goal.cost[r]);
  return s;
}

function goalAction(view: PlayerView, goal: Goal): Action {
  const player = view.players[view.me!].id;
  switch (goal.kind) {
    case 'house':
      return { player, type: 'buildHouse', vertex: goal.target };
    case 'mansion':
      return { player, type: 'upgradeMansion', vertex: goal.target };
    case 'dairy':
      return { player, type: 'upgradeDairy', vertex: goal.target };
    case 'path':
      return { player, type: 'buildPath', edge: goal.target };
    case 'devCard':
      return { player, type: 'buyDevCard' };
  }
}

function chooseWolf(
  view: PlayerView,
  profile: BotProfile,
  rng: Rng,
  wolfIndex: number,
): { hex: number; victim: Seat | null } {
  const me = view.me!;
  const topo = topologyOf(view);
  const hexes = legalWolfHexes(view, wolfIndex);
  if (!profile.smartWolf) {
    const notMine = hexes.filter(
      (h) => !topo.hexVertices[h].some((v) => view.buildings[v]?.owner === me),
    );
    const hex = rng.pick(notMine.length ? notMine : hexes);
    const victims = stealCandidates(view, hex, me);
    return { hex, victim: victims.length ? rng.pick(victims) : null };
  }
  const leader = leaderOpponent(view);
  let best = hexes[0];
  let bestScore = -Infinity;
  for (const h of hexes) {
    const p = pips(view.hexes[h].number);
    let score = 0;
    for (const v of topo.hexVertices[h]) {
      const b = view.buildings[v];
      if (!b) continue;
      const amount = view.config.production[b.type];
      if (b.owner === me) score -= p * amount * 3;
      else {
        const pts = view.players[b.owner].visiblePoints;
        score += p * amount * (1 + pts * 0.15) * (b.owner === leader ? 1.5 : 1);
      }
    }
    if (stealCandidates(view, h, me).length > 0) score += 1;
    score += rng.next() * 0.01;
    if (score > bestScore) {
      bestScore = score;
      best = h;
    }
  }
  const victims = stealCandidates(view, best, me);
  let victim: Seat | null = null;
  for (const v of victims) {
    if (
      victim === null ||
      view.players[v].visiblePoints > view.players[victim].visiblePoints ||
      (view.players[v].visiblePoints === view.players[victim].visiblePoints &&
        view.players[v].resourceCount > view.players[victim].resourceCount)
    ) {
      victim = v;
    }
  }
  return { hex: best, victim };
}

function chooseDiscard(view: PlayerView, profile: BotProfile, count: number): ResourceCounts {
  const have = { ...myResources(view) };
  const goal = bestGoal(view, profile);
  const keep = goal ? goal.cost : emptyCounts();
  const out = emptyCounts();
  for (let i = 0; i < count; i++) {
    let pick: Resource | null = null;
    let pickScore = -Infinity;
    for (const r of RESOURCES) {
      if (have[r] <= 0) continue;
      const score = have[r] - keep[r] * 1.5 - profile.weights.resources[r] * 0.3;
      if (score > pickScore) {
        pickScore = score;
        pick = r;
      }
    }
    if (!pick) break;
    have[pick]--;
    out[pick]++;
  }
  return out;
}

function choosePick(view: PlayerView, profile: BotProfile): Resource {
  const have = myResources(view);
  const goal = bestGoal(view, profile);
  const options = RESOURCES.filter((r) => view.bank[r] > 0);
  if (goal) {
    const missing = missingFor(have, goal.cost);
    const need = options.find((r) => missing[r] > 0);
    if (need) return need;
  }
  let best = options[0];
  for (const r of options) {
    if (have[r] - profile.weights.resources[r] < have[best] - profile.weights.resources[best]) {
      best = r;
    }
  }
  return best;
}

function chooseSetupHouse(view: PlayerView, profile: BotProfile, rng: Rng): number {
  const me = view.me!;
  const owned = ownedResourceTypes(view, me);
  const scored = legalSetupHouseVertices(view)
    .map((v) => ({ v, s: vertexValue(view, v, profile.weights.resources, owned) }))
    .sort((a, b) => b.s - a.s || a.v - b.v);
  const k = Math.max(1, Math.min(profile.setupTopK, scored.length));
  return scored[rng.int(k)].v;
}

function chooseSetupPath(view: PlayerView, profile: BotProfile): number {
  const topo = topologyOf(view);
  const edges = legalSetupPathEdges(view);
  const house = view.setup!.lastHouse!;
  let best = edges[0];
  let bestScore = -Infinity;
  for (const e of edges) {
    const [a, b] = topo.edges[e].vertices;
    const far = a === house ? b : a;
    let score = 0;
    for (const w of topo.vertices[far].neighbors) {
      if (w === house) continue;
      if (view.buildings[w] || topo.vertices[w].neighbors.some((x) => view.buildings[x])) continue;
      score = Math.max(score, vertexValue(view, w, profile.weights.resources));
    }
    if (score > bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

function respondToOffer(view: PlayerView, profile: BotProfile, rng: Rng): boolean {
  const offer = view.tradeOffer!;
  const have = myResources(view);
  if (!hasAtLeast(have, offer.get)) return false;
  // Do not feed a player who is about to win.
  if (view.players[offer.from].visiblePoints >= view.config.winPoints - 2) return false;
  const goal = bestGoal(view, profile);
  const before = goal ? sumCounts(missingFor(have, goal.cost)) : 0;
  const after = { ...have };
  for (const r of RESOURCES) after[r] = after[r] - offer.get[r] + offer.give[r];
  const afterMissing = goal ? sumCounts(missingFor(after, goal.cost)) : 0;
  const getCount = sumCounts(offer.give);
  const giveCount = sumCounts(offer.get);
  switch (profile.tradeAcceptance) {
    case 'random':
      return afterMissing <= before && rng.next() < 0.5;
    case 'fair':
      return afterMissing < before || (afterMissing === before && getCount > giveCount);
    case 'strict':
      return afterMissing < before && getCount >= giveCount;
  }
}

/** Plays a development card if it clearly helps; returns null otherwise. */
function considerDevCard(view: PlayerView, profile: BotProfile, rng: Rng): Action | null {
  const me = view.me!;
  if (!canPlayDevCardNow(view, me)) return null;
  const player = view.players[me].id;
  const cards = view.players[me].devCards ?? [];
  const topo = topologyOf(view);
  const have = myResources(view);
  const goal = bestGoal(view, profile);

  if (cards.includes('shepherdDog')) {
    const wolfOnMe = topo.hexVertices[view.wolves[0]].some((v) => view.buildings[v]?.owner === me);
    const myDogs = view.players[me].playedDogs;
    const maxOther = Math.max(...view.players.filter((_, i) => i !== me).map((p) => p.playedDogs));
    const takesFold =
      myDogs + 1 >= view.config.strongestFoldMin &&
      myDogs + 1 > maxOther &&
      view.awards.strongestFold !== me;
    if (wolfOnMe || takesFold || (view.phase === 'roll' && rng.next() < 0.15)) {
      const { hex, victim } = chooseWolf(view, profile, rng, 0);
      return { player, type: 'playDevCard', play: { card: 'shepherdDog', hex, victim } };
    }
  }
  if (view.phase !== 'main') return null;
  if (cards.includes('abundance') && goal) {
    const missing = missingFor(have, goal.cost);
    const list: Resource[] = [];
    for (const r of RESOURCES) for (let i = 0; i < missing[r]; i++) list.push(r);
    if (list.length > 0 && list.length <= 2) {
      while (list.length < 2) list.push(choosePick(view, profile));
      const need = emptyCounts();
      for (const r of list) need[r]++;
      if (hasAtLeast(view.bank, need)) {
        return {
          player,
          type: 'playDevCard',
          play: { card: 'abundance', resources: [list[0], list[1]] },
        };
      }
    }
  }
  if (cards.includes('marketDay') && goal) {
    const missing = missingFor(have, goal.cost);
    const r = RESOURCES.find((x) => missing[x] > 0);
    const othersCards = view.players.reduce((s, p, i) => s + (i === me ? 0 : p.resourceCount), 0);
    if (r && othersCards >= 6) {
      return { player, type: 'playDevCard', play: { card: 'marketDay', resource: r } };
    }
  }
  if (cards.includes('pickaxe') && piecesLeft(view, me).path >= 2) {
    if (
      legalPathEdges(view, me).length > 0 &&
      (goal?.kind === 'path' || profile.chaseLongestPath)
    ) {
      return { player, type: 'playDevCard', play: { card: 'pickaxe' } };
    }
  }
  return null;
}

function tradeTowardGoal(view: PlayerView, profile: BotProfile, goal: Goal): Action | null {
  const me = view.me!;
  const player = view.players[me].id;
  const have = myResources(view);
  const missing = missingFor(have, goal.cost);
  const need = RESOURCES.find((r) => missing[r] > 0 && view.bank[r] > 0);
  if (!need) return null;
  const extra = surplus(have, goal);
  const missingTotal = sumCounts(missing);

  if (ownsDairy(view, me) && extra.sheep >= view.config.dairy.tradeGiveSheep && need !== 'sheep') {
    return { player, type: 'dairyTrade', get: need };
  }
  if (activeEvent(view) === 'caravan') {
    const give = toCounts(view.config.events.caravan.give);
    const get = toCounts(view.config.events.caravan.get);
    const usesSurplus = RESOURCES.every((r) => give[r] <= extra[r]);
    const helps = RESOURCES.some((r) => get[r] > 0 && missing[r] > 0);
    if (usesSurplus && helps) return { player, type: 'caravanTrade' };
  }
  // Bank: only when the remaining gap is small enough to be worth it.
  let bestGive: Resource | null = null;
  let bestRatio = Infinity;
  for (const r of RESOURCES) {
    const ratio = bankTradeRatio(view, me, r);
    if (extra[r] >= ratio && ratio < bestRatio) {
      bestRatio = ratio;
      bestGive = r;
    }
  }
  if (bestGive && (missingTotal <= 2 || bestRatio <= 3)) {
    return { player, type: 'bankTrade', give: bestGive, get: need };
  }
  if (profile.offerTrades && view.tradeOffersThisTurn < profile.maxOffersPerTurn) {
    let give: Resource | null = null;
    for (const r of RESOURCES) if (extra[r] > 0 && (!give || extra[r] > extra[give])) give = r;
    if (give) {
      const leader = leaderOpponent(view);
      const to = view.players
        .map((_, i) => i)
        .filter(
          (i) =>
            i !== me &&
            !(
              i === leader &&
              view.players[i].visiblePoints >= view.config.winPoints - 3 &&
              profile.tradeAcceptance === 'strict'
            ),
        );
      if (to.length > 0) {
        return {
          player,
          type: 'offerTrade',
          give: toCounts({ [give]: 1 }),
          get: toCounts({ [need]: 1 }),
          to,
        };
      }
    }
  }
  return null;
}

function mainPhase(view: PlayerView, profile: BotProfile, rng: Rng): Action {
  const me = view.me!;
  const player = view.players[me].id;
  const have = myResources(view);

  const dev = considerDevCard(view, profile, rng);
  if (dev) return dev;

  // Free paths first (pickaxe / traveling craftsman).
  const p = view.players[me];
  if ((p.freePathsTurn > 0 || p.freePathsSeason > 0) && piecesLeft(view, me).path > 0) {
    const route = candidateGoals(view, profile.weights).find((g) => g.kind === 'path');
    const edges = legalPathEdges(view, me);
    if (edges.length > 0) {
      const edge = route ? route.target : bestLongestPathEdge(view, edges);
      return { player, type: 'buildPath', edge };
    }
  }

  const goals = candidateGoals(view, profile.weights)
    .filter((g) => affordable(view, g))
    .sort((a, b) => b.score - a.score);
  if (goals.length > 0) {
    const pick = rng.next() < profile.noise ? rng.pick(goals) : goals[0];
    // Avoid spending on a dev card if a better goal is within reach.
    const top = bestGoal(view, profile);
    if (
      pick.kind !== 'devCard' ||
      !top ||
      top.kind === 'devCard' ||
      sumCounts(missingFor(have, top.cost)) > 2
    ) {
      return goalAction(view, pick);
    }
  }

  if (profile.chaseLongestPath && canBuildPaths(view)) {
    const action = longestPathMove(view);
    if (action) return action;
  }

  const goal = bestGoal(view, profile);
  if (goal) {
    const trade = tradeTowardGoal(view, profile, goal);
    if (trade) return trade;
  }

  if (profile.contributeImece && activeEvent(view) === 'imece') {
    const mine = view.seasonState!.imece[me];
    const extra = surplus(have, goal);
    const r = RESOURCES.find((x) => extra[x] > 0);
    if (r && (mine < view.config.events.imece.minContribution || sumCounts(have) > 7)) {
      return { player, type: 'contributeImece', resource: r };
    }
  }

  // Too many cards: spend on a dev card rather than lose them to the wolf.
  if (sumCounts(have) > view.config.handLimit && hasAtLeast(have, costOf(view, 'devCard'))) {
    if (view.devDeckCount > 0) return { player, type: 'buyDevCard' };
  }

  return { player, type: 'endTurn' };
}

function canBuildPaths(view: PlayerView): boolean {
  const me = view.me!;
  return piecesLeft(view, me).path > 0 && hasAtLeast(myResources(view), costOf(view, 'path'));
}

function bestLongestPathEdge(view: PlayerView, edges: number[]): number {
  const me = view.me!;
  let best = edges[0];
  let bestLen = -1;
  for (const e of edges) {
    const paths = view.paths.slice();
    paths[e] = me;
    const len = longestPathLength({ ...view, paths }, me);
    if (len > bestLen) {
      bestLen = len;
      best = e;
    }
  }
  return best;
}

function longestPathMove(view: PlayerView): Action | null {
  const me = view.me!;
  const mine = longestPathLength(view, me);
  const holder = view.awards.longestPath;
  if (holder === me) return null;
  const target = holder === null ? view.config.longestPathMin : longestPathLength(view, holder) + 1;
  if (target - mine > 2 || sumCounts(myResources(view)) < 4) return null;
  const edges = legalPathEdges(view, me);
  if (edges.length === 0) return null;
  return { player: view.players[me].id, type: 'buildPath', edge: bestLongestPathEdge(view, edges) };
}

export function heuristicDecide(view: PlayerView, profile: BotProfile, rng: Rng): Action {
  const me = view.me;
  if (me === null) throw new Error('bot needs a seated view');
  const player = view.players[me].id;

  const pending = activePendingFor(view, me);
  if (pending) {
    switch (pending.kind) {
      case 'discard':
        return { player, type: 'discard', resources: chooseDiscard(view, profile, pending.count) };
      case 'pick':
        return { player, type: 'pickResource', resource: choosePick(view, profile) };
      case 'moveWolf': {
        const { hex, victim } = chooseWolf(view, profile, rng, pending.wolfIndex);
        return { player, type: 'moveWolf', hex, victim };
      }
      case 'placeFountain': {
        const topo = topologyOf(view);
        let best = -1;
        let bestScore = -Infinity;
        for (const h of legalFountainHexes(view)) {
          let score = 0;
          for (const v of topo.hexVertices[h]) {
            const b = view.buildings[v];
            if (b && pending.contributors.includes(b.owner)) {
              score += (b.owner === me ? 2 : -1) * pips(view.hexes[h].number);
            }
          }
          if (score > bestScore) {
            bestScore = score;
            best = h;
          }
        }
        return { player, type: 'placeFountain', hex: best };
      }
    }
  }

  if (view.tradeOffer) {
    if (view.tradeOffer.from === me) return { player, type: 'cancelTrade' };
    return { player, type: 'respondTrade', accept: respondToOffer(view, profile, rng) };
  }

  if (view.phase === 'setup') {
    if (view.setup!.expect === 'house') {
      return { player, type: 'buildHouse', vertex: chooseSetupHouse(view, profile, rng) };
    }
    return { player, type: 'buildPath', edge: chooseSetupPath(view, profile) };
  }

  if (view.phase === 'roll') {
    const dev = considerDevCard(view, profile, rng);
    if (dev) return dev;
    return { player, type: 'rollDice' };
  }

  return mainPhase(view, profile, rng);
}
