// The rules engine. Public API:
//   createGame, applyAction, getLegalActions, getWaitingPlayers.
// applyAction never mutates its input: it clones the mutable parts of the
// state, applies the action to the clone and returns it with emitted events.

import { generateRandomBoard, starterBoard } from './board';
import { resolveConfig, type DeepPartial, type GameConfig } from './config';
import {
  addCounts,
  countsToList,
  emptyCounts,
  filledCounts,
  hasAtLeast,
  isResource,
  isValidCounts,
  subCounts,
  toCounts,
  totalCount,
} from './resources';
import { Rng, rngFromSeed } from './rng';
import {
  activeEvent,
  activePendingFor,
  awardScores,
  bankTradeRatio,
  canAfford,
  canPlayDevCardNow,
  costOf,
  currentSeason,
  handSize,
  hiddenPoints,
  isLegalPathEdge,
  isVertexOpen,
  legalDairyVertices,
  legalHouseVertices,
  legalMansionVertices,
  legalPathEdges,
  legalSetupHouseVertices,
  legalSetupPathEdges,
  legalWolfHexes,
  ownsDairy,
  piecesLeft,
  playableDevCards,
  resolveAward,
  seatOf,
  stealCandidates,
  topologyOf,
  totalPoints,
  visiblePoints,
  waitingSeats,
  type RulesView,
} from './rules/queries';
import type { Topology } from './topology';
import {
  RESOURCES,
  VP_CARDS,
  type Action,
  type ApplyResult,
  type AwardType,
  type DevCardPlay,
  type DevCardType,
  type EventCardType,
  type GameEvent,
  type GameMode,
  type GameState,
  type PendingItem,
  type PlayerId,
  type PlayerState,
  type Resource,
  type ResourceCounts,
  type Season,
  type Seat,
  type Terrain,
} from './types';

export interface CreateGameOptions {
  players: { id: PlayerId; name: string }[];
  mode: GameMode;
  seed: string | number;
  config?: DeepPartial<GameConfig>;
  /** 'random' (default) builds a seeded random board, 'starter' the fixed layout. */
  board?: 'random' | 'starter';
}

const DEV_CARD_ORDER: readonly DevCardType[] = [
  'shepherdDog',
  'pickaxe',
  'abundance',
  'marketDay',
  ...VP_CARDS,
];

const EVENT_ORDER: readonly EventCardType[] = [
  'fertileRain',
  'fair',
  'travelingCraftsman',
  'springFestival',
  'caravan',
  'hail',
  'drought',
  'harshWinter',
  'wolfPack',
  'wedding',
  'headman',
  'imece',
];

export function createGame(options: CreateGameOptions): GameState {
  const config = resolveConfig(options.config);
  const n = options.players.length;
  if (n < config.minPlayers || n > config.maxPlayers) throw new Error('invalidPlayerCount');
  const ids = new Set(options.players.map((p) => p.id));
  if (ids.size !== n) throw new Error('duplicatePlayerId');

  const seed = String(options.seed);
  const rng = rngFromSeed(seed);
  const board =
    options.board === 'starter' ? starterBoard(config) : generateRandomBoard(config, rng);
  const topo = topologyOf({ config });

  const devDeck: DevCardType[] = [];
  for (const c of DEV_CARD_ORDER) for (let i = 0; i < config.devCards[c]; i++) devDeck.push(c);
  rng.shuffle(devDeck);

  const eventDeck: EventCardType[] = [];
  if (options.mode === 'full') {
    for (const c of EVENT_ORDER)
      for (let i = 0; i < config.events.counts[c]; i++) eventDeck.push(c);
    rng.shuffle(eventDeck);
  }

  const wolfStart = board.hexes.findIndex((h) => h.terrain === config.wolfStartTerrain);

  const order: Seat[] = [];
  for (let round = 0; round < config.setup.rounds; round++) {
    for (let i = 0; i < n; i++) order.push(round % 2 === 0 ? i : n - 1 - i);
  }

  const players: PlayerState[] = options.players.map((p) => ({
    id: p.id,
    name: p.name,
    resources: emptyCounts(),
    devCards: [],
    newDevCards: [],
    playedDevCards: [],
    playedDogs: 0,
    freePathsTurn: 0,
    freePathsSeason: 0,
  }));

  return {
    version: 1,
    config,
    mode: options.mode,
    seed,
    rng: rng.state,
    step: 0,
    hexes: board.hexes,
    harbors: board.harbors,
    buildings: topo.vertices.map(() => null),
    paths: topo.edges.map(() => null),
    fountains: [],
    wolves: wolfStart >= 0 ? [wolfStart] : [0],
    players,
    bank: filledCounts(config.bankPerResource),
    devDeck,
    eventDeck,
    eventDiscard: [],
    phase: 'setup',
    setup: { order, step: 0, expect: 'house', lastHouse: null },
    current: order[0],
    round: 0,
    turn: 0,
    dice: null,
    devCardsPlayedThisTurn: 0,
    tradeOffersThisTurn: 0,
    pending: [],
    tradeOffer: null,
    seasonState: null,
    awards: { longestPath: null, strongestFold: null },
    winner: null,
  };
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

interface Ctx {
  s: GameState;
  rng: Rng;
  events: GameEvent[];
  topo: Topology;
}

class RuleError extends Error {}

function fail(code: string): never {
  throw new RuleError(code);
}

function cloneState(s: GameState): GameState {
  return {
    ...s,
    buildings: s.buildings.slice(),
    paths: s.paths.slice(),
    fountains: s.fountains.slice(),
    wolves: s.wolves.slice(),
    players: s.players.map((p) => ({
      ...p,
      resources: { ...p.resources },
      devCards: p.devCards.slice(),
      newDevCards: p.newDevCards.slice(),
      playedDevCards: p.playedDevCards.slice(),
    })),
    bank: { ...s.bank },
    devDeck: s.devDeck.slice(),
    eventDeck: s.eventDeck.slice(),
    eventDiscard: s.eventDiscard.slice(),
    setup: s.setup ? { ...s.setup, order: s.setup.order } : null,
    dice: s.dice ? [s.dice[0], s.dice[1]] : null,
    pending: s.pending.map((p) => ({ ...p })),
    tradeOffer: s.tradeOffer
      ? { ...s.tradeOffer, to: s.tradeOffer.to.slice(), rejected: s.tradeOffer.rejected.slice() }
      : null,
    seasonState: s.seasonState
      ? {
          ...s.seasonState,
          blockedHexes: s.seasonState.blockedHexes.slice(),
          imece: s.seasonState.imece.slice(),
        }
      : null,
    awards: { ...s.awards },
  };
}

function pay(ctx: Ctx, seat: Seat, cost: ResourceCounts): void {
  const p = ctx.s.players[seat];
  if (!hasAtLeast(p.resources, cost)) fail('cannotAfford');
  p.resources = subCounts(p.resources, cost);
  ctx.s.bank = addCounts(ctx.s.bank, cost);
}

function takeFromBank(ctx: Ctx, seat: Seat, r: Resource, amount: number): number {
  const got = Math.min(amount, ctx.s.bank[r]);
  ctx.s.bank[r] -= got;
  ctx.s.players[seat].resources[r] += got;
  return got;
}

function transfer(ctx: Ctx, from: Seat, to: Seat, c: ResourceCounts): void {
  const a = ctx.s.players[from];
  const b = ctx.s.players[to];
  a.resources = subCounts(a.resources, c);
  b.resources = addCounts(b.resources, c);
}

/** Moves one random resource card from victim to thief. */
function stealRandom(ctx: Ctx, thief: Seat, victim: Seat, reason: string): void {
  const list = countsToList(ctx.s.players[victim].resources);
  if (list.length === 0) {
    ctx.events.push({ type: 'stolen', thief, victim, resource: null, reason });
    return;
  }
  const r = list[ctx.rng.int(list.length)];
  ctx.s.players[victim].resources[r]--;
  ctx.s.players[thief].resources[r]++;
  ctx.events.push({ type: 'stolen', thief, victim, resource: r, reason });
}

function addPending(ctx: Ctx, item: PendingItem): void {
  if (item.kind === 'pick' || item.kind === 'discard') {
    const existing = ctx.s.pending.find(
      (p) => p.kind === item.kind && p.seat === item.seat && p.reason === item.reason,
    );
    if (existing && (existing.kind === 'pick' || existing.kind === 'discard')) {
      existing.count += item.count;
      return;
    }
  }
  ctx.s.pending.push(item);
}

/** Drops pending items that can no longer be resolved. */
function normalizePending(ctx: Ctx): void {
  const s = ctx.s;
  const bankTotal = totalCount(s.bank);
  s.pending = s.pending.filter((p) => {
    if (p.kind === 'pick') return p.count > 0 && bankTotal > 0;
    if (p.kind === 'discard') {
      p.count = Math.min(p.count, handSize(s, p.seat));
      return p.count > 0;
    }
    return true;
  });
}

function updateAwards(ctx: Ctx): void {
  const s = ctx.s;
  const awards: [AwardType, number][] = [
    ['longestPath', s.config.longestPathMin],
    ['strongestFold', s.config.strongestFoldMin],
  ];
  for (const [award, min] of awards) {
    const prev = s.awards[award];
    const next = resolveAward(awardScores(s, award), prev, min);
    if (next !== prev) {
      s.awards[award] = next;
      ctx.events.push({ type: 'awardChanged', award, from: prev, to: next });
    }
  }
}

function checkWin(ctx: Ctx): void {
  const s = ctx.s;
  if (s.phase === 'gameOver' || s.phase === 'setup') return;
  const seat = s.current;
  const pts = totalPoints(s, seat) ?? 0;
  if (pts >= s.config.winPoints) {
    s.winner = seat;
    s.phase = 'gameOver';
    s.pending = [];
    s.tradeOffer = null;
    ctx.events.push({
      type: 'gameOver',
      winner: seat,
      points: s.players.map((_, i) => totalPoints(s, i) ?? 0),
    });
  }
}

function seatsInTurnOrder(s: GameState): Seat[] {
  const n = s.players.length;
  return Array.from({ length: n }, (_, i) => (s.current + i) % n);
}

// ---------------------------------------------------------------------------
// Seasons and village events
// ---------------------------------------------------------------------------

function terrainMultiplier(s: GameState, terrain: Terrain): number {
  const season = currentSeason(s);
  if (!season) return 1;
  let m = s.config.seasons.multipliers[season][terrain] ?? 1;
  if (activeEvent(s) === 'drought' && terrain === s.config.events.drought.terrain) m = 0;
  return m;
}

function isEventEligible(s: GameState, card: EventCardType, season: Season): boolean {
  if (!s.config.events.allowedSeasons[card].includes(season)) return false;
  if (card === 'imece' && s.fountains.length >= s.config.events.imece.maxFountains) return false;
  return true;
}

/**
 * Draws the first card from the top that fits the season. Unfitting cards stay
 * in place. If none fits, discards are shuffled back in and the search repeats.
 */
function drawEvent(ctx: Ctx, season: Season): EventCardType | null {
  const s = ctx.s;
  let idx = s.eventDeck.findIndex((c) => isEventEligible(s, c, season));
  if (idx < 0 && s.eventDiscard.length > 0) {
    s.eventDeck = ctx.rng.shuffle([...s.eventDeck, ...s.eventDiscard]);
    s.eventDiscard = [];
    idx = s.eventDeck.findIndex((c) => isEventEligible(s, c, season));
  }
  if (idx < 0) return null;
  return s.eventDeck.splice(idx, 1)[0];
}

/** Lowest visible points; ties go to the seat that comes first in turn order. */
function lowestVisibleSeat(s: GameState, among: Seat[]): Seat {
  const order = seatsInTurnOrder(s).filter((x) => among.includes(x));
  let best = order[0];
  for (const seat of order) if (visiblePoints(s, seat) < visiblePoints(s, best)) best = seat;
  return best;
}

function startSeason(ctx: Ctx): void {
  const s = ctx.s;
  const n = s.players.length;
  const index = s.seasonState ? s.seasonState.index + 1 : 0;
  const order = s.config.seasons.order;
  const season = order[index % order.length];
  const event = drawEvent(ctx, season);
  s.seasonState = {
    index,
    season,
    event,
    blockedHexes: [],
    headman: null,
    imece: Array.from({ length: n }, () => 0),
    ...(s.config.seasons.rotateStart
      ? { endsAtTurn: s.turn + s.config.seasons.roundsPerSeason * n + 1 }
      : {}),
  };
  ctx.events.push({ type: 'seasonStarted', season, index, event });
  const ev = s.config.events;

  switch (event) {
    case 'springFestival':
      for (const seat of seatsInTurnOrder(s)) {
        addPending(ctx, {
          kind: 'pick',
          seat,
          count: ev.springFestivalPicks,
          reason: 'springFestival',
        });
      }
      break;
    case 'travelingCraftsman':
      for (const p of s.players) p.freePathsSeason = ev.craftsmanPaths;
      break;
    case 'harshWinter':
      for (const seat of seatsInTurnOrder(s)) {
        const p = s.players[seat];
        const { pay: res, amount } = ev.harshWinter;
        if (p.resources[res] >= amount) {
          p.resources[res] -= amount;
          s.bank[res] += amount;
          ctx.events.push({ type: 'eventPaid', seat, resource: res, reason: 'harshWinter' });
        } else {
          addPending(ctx, { kind: 'discard', seat, count: amount, reason: 'harshWinter' });
        }
      }
      break;
    case 'hail': {
      const fields = s.hexes
        .map((h, i) => (h.terrain === ev.hail.terrain ? i : -1))
        .filter((i) => i >= 0);
      ctx.rng.shuffle(fields);
      for (const h of fields.slice(0, ev.hail.hexes)) {
        s.seasonState.blockedHexes.push(h);
        ctx.events.push({ type: 'hailStruck', hex: h });
      }
      break;
    }
    case 'headman': {
      const seat = lowestVisibleSeat(s, seatsInTurnOrder(s));
      s.seasonState.headman = seat;
      ctx.events.push({ type: 'headmanChosen', seat });
      break;
    }
    case 'wedding': {
      const all = seatsInTurnOrder(s);
      const host = lowestVisibleSeat(s, all);
      const others = all
        .filter((x) => x !== host)
        .map((seat, orderIdx) => ({ seat, orderIdx }))
        .sort(
          (a, b) =>
            visiblePoints(s, b.seat) - visiblePoints(s, a.seat) ||
            handSize(s, b.seat) - handSize(s, a.seat) ||
            a.orderIdx - b.orderIdx,
        )
        .slice(0, ev.wedding.givers);
      for (const g of others) {
        for (let k = 0; k < ev.wedding.cardsPerGiver; k++)
          stealRandom(ctx, host, g.seat, 'wedding');
      }
      break;
    }
    default:
      break;
  }
}

function endSeason(ctx: Ctx): void {
  const s = ctx.s;
  const ss = s.seasonState;
  if (!ss) return;
  const ev = s.config.events;
  if (ss.event === 'imece' && s.fountains.length < ev.imece.maxFountains) {
    const contributors = ss.imece
      .map((c, seat) => (c >= ev.imece.minContribution ? seat : -1))
      .filter((x) => x >= 0);
    if (contributors.length > 0) {
      const chooser = lowestVisibleSeat(s, contributors);
      addPending(ctx, { kind: 'placeFountain', seat: chooser, contributors });
    }
  }
  for (const p of s.players) p.freePathsSeason = 0;
  if (s.wolves.length > 1) s.wolves = [s.wolves[0]];
  if (ss.event) s.eventDiscard.push(ss.event);
  ctx.events.push({ type: 'seasonEnded', season: ss.season, event: ss.event });
}

// ---------------------------------------------------------------------------
// Turn flow
// ---------------------------------------------------------------------------

function startTurn(ctx: Ctx): void {
  const s = ctx.s;
  s.phase = 'roll';
  s.dice = null;
  s.devCardsPlayedThisTurn = 0;
  s.tradeOffersThisTurn = 0;
  ctx.events.push({ type: 'turnStarted', seat: s.current, round: s.round, turn: s.turn });
  if (activeEvent(s) === 'headman' && s.seasonState?.headman === s.current) {
    addPending(ctx, {
      kind: 'pick',
      seat: s.current,
      count: s.config.events.headman.picksPerTurn,
      reason: 'headman',
    });
  }
  checkWin(ctx);
}

function beginMainPhase(ctx: Ctx): void {
  const s = ctx.s;
  s.setup = null;
  s.current = 0;
  s.round = 0;
  s.turn = 0;
  if (s.mode === 'full') startSeason(ctx);
  startTurn(ctx);
}

/** True when the season ends before the upcoming turn (`s.turn` already advanced). */
function seasonIsOver(s: GameState, newRound: boolean): boolean {
  const endsAt = s.seasonState?.endsAtTurn;
  if (endsAt !== undefined) return s.turn >= endsAt;
  return newRound && s.round % s.config.seasons.roundsPerSeason === 0;
}

function endTurn(ctx: Ctx): void {
  const s = ctx.s;
  if (s.tradeOffer) {
    s.tradeOffer = null;
    ctx.events.push({ type: 'tradeClosed', reason: 'turnEnded' });
  }
  const p = s.players[s.current];
  p.devCards.push(...p.newDevCards);
  p.newDevCards = [];
  p.freePathsTurn = 0;
  ctx.events.push({ type: 'turnEnded', seat: s.current });
  const n = s.players.length;
  const next = (s.current + 1) % n;
  s.turn++;
  s.current = next;
  if (next === 0) s.round++;
  if (s.mode === 'full' && seasonIsOver(s, next === 0)) {
    endSeason(ctx);
    startSeason(ctx);
  }
  startTurn(ctx);
}

function produce(ctx: Ctx, roll: number): void {
  const s = ctx.s;
  const n = s.players.length;
  const gains: ResourceCounts[] = Array.from({ length: n }, emptyCounts);
  const cheese: number[] = Array.from({ length: n }, () => 0);
  const blockedHexes: number[] = [];
  const ev = s.config.events;
  const event = activeEvent(s);

  for (let h = 0; h < s.hexes.length; h++) {
    const hex = s.hexes[h];
    if (hex.number !== roll || hex.terrain === 'steppe') continue;
    const mult = terrainMultiplier(s, hex.terrain);
    const blocked =
      s.wolves.includes(h) || mult === 0 || (s.seasonState?.blockedHexes.includes(h) ?? false);
    if (blocked) {
      blockedHexes.push(h);
      continue;
    }
    const res = s.config.terrainResource[hex.terrain];
    const fountains = s.fountains.filter((f) => f.hex === h);
    for (const v of ctx.topo.hexVertices[h]) {
      const b = s.buildings[v];
      if (!b) continue;
      let amount = s.config.production[b.type] * mult;
      if (event === 'fertileRain' && hex.terrain === ev.fertileRain.terrain) {
        amount += ev.fertileRain.bonus;
      }
      for (const f of fountains) {
        if (f.contributors.includes(b.owner)) amount += ev.imece.fountainBonus;
      }
      gains[b.owner][res] += amount;
      if (b.type === 'dairy' && hex.terrain === s.config.dairy.requiredAdjacentTerrain) {
        cheese[b.owner] += s.config.dairy.cheesePicks;
      }
    }
  }

  // Bank shortage: if the bank cannot pay everyone, nobody gets that resource,
  // unless only one player is owed it (then they get what is left).
  const shortage: Resource[] = [];
  for (const r of RESOURCES) {
    const owed = gains.reduce((sum, g) => sum + g[r], 0);
    if (owed <= s.bank[r]) continue;
    shortage.push(r);
    const receivers = gains.filter((g) => g[r] > 0);
    if (receivers.length === 1) receivers[0][r] = s.bank[r];
    else for (const g of gains) g[r] = 0;
  }
  gains.forEach((g, seat) => {
    for (const r of RESOURCES) {
      s.bank[r] -= g[r];
      s.players[seat].resources[r] += g[r];
    }
  });
  ctx.events.push({ type: 'produced', gains, shortage, blockedHexes });
  for (const seat of seatsInTurnOrder(s)) {
    if (cheese[seat] > 0) {
      ctx.events.push({ type: 'cheese', seat, picks: cheese[seat] });
      addPending(ctx, { kind: 'pick', seat, count: cheese[seat], reason: 'cheese' });
    }
  }
}

function rollDice(ctx: Ctx, seat: Seat): void {
  const s = ctx.s;
  const { count, sides, wolfRoll } = s.config.dice;
  const dice: number[] = [];
  for (let i = 0; i < count; i++) dice.push(1 + ctx.rng.int(sides));
  const pair: [number, number] = [dice[0], dice[1] ?? 0];
  s.dice = pair;
  s.phase = 'main';
  const sum = dice.reduce((a, b) => a + b, 0);
  ctx.events.push({ type: 'diceRolled', seat, dice: pair });
  if (sum === wolfRoll) {
    for (const p of seatsInTurnOrder(s)) {
      const size = handSize(s, p);
      if (size > s.config.handLimit) {
        addPending(ctx, { kind: 'discard', seat: p, count: Math.floor(size / 2), reason: 'wolf' });
      }
    }
    const wolves = activeEvent(s) === 'wolfPack' ? s.config.events.wolfPackWolves : 1;
    for (let i = 0; i < wolves; i++) addPending(ctx, { kind: 'moveWolf', seat, wolfIndex: i });
  } else {
    produce(ctx, sum);
  }
}

function moveWolf(ctx: Ctx, seat: Seat, wolfIndex: number, hex: number, victim: Seat | null): void {
  const s = ctx.s;
  if (!Number.isInteger(hex) || !legalWolfHexes(s, wolfIndex).includes(hex)) fail('illegalHex');
  const candidates = stealCandidates(s, hex, seat);
  if (candidates.length > 0) {
    if (victim === null || !candidates.includes(victim)) fail('illegalVictim');
  } else if (victim !== null) {
    fail('illegalVictim');
  }
  if (wolfIndex < s.wolves.length) s.wolves[wolfIndex] = hex;
  else s.wolves.push(hex);
  ctx.events.push({ type: 'wolfMoved', seat, hex, wolfIndex });
  if (victim !== null) stealRandom(ctx, seat, victim, 'wolf');
}

// ---------------------------------------------------------------------------
// Action handlers
// ---------------------------------------------------------------------------

function handleSetup(ctx: Ctx, seat: Seat, action: Action): void {
  const s = ctx.s;
  const setup = s.setup!;
  if (seat !== setup.order[setup.step]) fail('notYourTurn');
  if (action.type === 'buildHouse') {
    if (setup.expect !== 'house') fail('expectPath');
    const v = action.vertex;
    if (!Number.isInteger(v) || v < 0 || v >= s.buildings.length || !isVertexOpen(s, v)) {
      fail('illegalVertex');
    }
    s.buildings[v] = { owner: seat, type: 'house' };
    ctx.events.push({ type: 'built', seat, piece: 'house', at: v });
    const placementRound = Math.floor(setup.step / s.players.length) + 1;
    if (placementRound === s.config.setup.resourceRound) {
      const got = emptyCounts();
      for (const h of ctx.topo.vertices[v].hexes) {
        const t = s.hexes[h].terrain;
        if (t === 'steppe') continue;
        const r = s.config.terrainResource[t];
        got[r] += takeFromBank(ctx, seat, r, 1);
      }
      ctx.events.push({ type: 'setupResources', seat, resources: got });
    }
    setup.lastHouse = v;
    setup.expect = 'path';
    return;
  }
  if (action.type === 'buildPath') {
    if (setup.expect !== 'path') fail('expectHouse');
    if (!legalSetupPathEdges(s).includes(action.edge)) fail('illegalEdge');
    s.paths[action.edge] = seat;
    ctx.events.push({ type: 'built', seat, piece: 'path', at: action.edge });
    setup.step++;
    setup.expect = 'house';
    setup.lastHouse = null;
    if (setup.step >= setup.order.length) beginMainPhase(ctx);
    else s.current = setup.order[setup.step];
    return;
  }
  fail('illegalInSetup');
}

function handlePending(ctx: Ctx, seat: Seat, action: Action): void {
  const s = ctx.s;
  const item = activePendingFor(s, seat);
  if (!item) fail('waitingForOthers');
  const remove = () => {
    s.pending.splice(s.pending.indexOf(item), 1);
  };
  switch (action.type) {
    case 'discard': {
      if (item.kind !== 'discard') fail('wrongDecision');
      if (!isValidCounts(action.resources)) fail('invalidResources');
      if (totalCount(action.resources) !== item.count) fail('wrongDiscardCount');
      pay(ctx, seat, action.resources);
      ctx.events.push({ type: 'discarded', seat, resources: { ...action.resources } });
      remove();
      return;
    }
    case 'pickResource': {
      if (item.kind !== 'pick') fail('wrongDecision');
      if (!isResource(action.resource)) fail('invalidResources');
      if (s.bank[action.resource] <= 0) fail('bankEmpty');
      takeFromBank(ctx, seat, action.resource, 1);
      ctx.events.push({ type: 'picked', seat, resource: action.resource, reason: item.reason });
      item.count--;
      if (item.count <= 0) remove();
      return;
    }
    case 'moveWolf': {
      if (item.kind !== 'moveWolf') fail('wrongDecision');
      moveWolf(ctx, seat, item.wolfIndex, action.hex, action.victim);
      remove();
      return;
    }
    case 'placeFountain': {
      if (item.kind !== 'placeFountain') fail('wrongDecision');
      if (!legalFountainHexes(s).includes(action.hex)) fail('illegalHex');
      s.fountains = [...s.fountains, { hex: action.hex, contributors: item.contributors.slice() }];
      ctx.events.push({
        type: 'fountainPlaced',
        seat,
        hex: action.hex,
        contributors: item.contributors.slice(),
      });
      remove();
      return;
    }
    default:
      fail('pendingDecision');
  }
}

export function legalFountainHexes(s: RulesView): number[] {
  const out: number[] = [];
  s.hexes.forEach((h, i) => {
    if (h.terrain !== 'steppe' && !s.fountains.some((f) => f.hex === i)) out.push(i);
  });
  return out;
}

function handleTradeResponse(ctx: Ctx, seat: Seat, action: Action): void {
  const s = ctx.s;
  const offer = s.tradeOffer!;
  if (action.type === 'cancelTrade') {
    if (seat !== offer.from) fail('notOfferer');
    s.tradeOffer = null;
    ctx.events.push({ type: 'tradeClosed', reason: 'cancelled' });
    return;
  }
  if (action.type !== 'respondTrade') fail('tradeOfferOpen');
  if (!offer.to.includes(seat) || offer.rejected.includes(seat)) fail('notOfferTarget');
  if (action.accept) {
    if (!hasAtLeast(s.players[seat].resources, offer.get)) fail('cannotAfford');
    if (!hasAtLeast(s.players[offer.from].resources, offer.give)) fail('offererCannotAfford');
    transfer(ctx, offer.from, seat, offer.give);
    transfer(ctx, seat, offer.from, offer.get);
    ctx.events.push({
      type: 'tradeAccepted',
      from: offer.from,
      to: seat,
      give: { ...offer.give },
      get: { ...offer.get },
    });
    s.tradeOffer = null;
    return;
  }
  offer.rejected.push(seat);
  ctx.events.push({ type: 'tradeRejected', seat });
  if (offer.to.every((t) => offer.rejected.includes(t))) {
    s.tradeOffer = null;
    ctx.events.push({ type: 'tradeClosed', reason: 'allRejected' });
  }
}

function playDevCard(ctx: Ctx, seat: Seat, play: DevCardPlay): void {
  const s = ctx.s;
  if (!canPlayDevCardNow(s, seat)) fail('cannotPlayDevCard');
  const p = s.players[seat];
  if (!play || typeof play !== 'object') fail('invalidAction');
  const idx = p.devCards.indexOf(play.card);
  if (idx < 0 || VP_CARDS.includes(play.card)) fail('cardNotPlayable');
  switch (play.card) {
    case 'shepherdDog':
      moveWolf(ctx, seat, 0, play.hex, play.victim);
      p.playedDogs++;
      break;
    case 'pickaxe':
      p.freePathsTurn += Math.min(s.config.pickaxePaths, piecesLeft(s, seat).path);
      break;
    case 'abundance': {
      const rs = play.resources;
      if (!Array.isArray(rs) || rs.length !== s.config.abundancePicks || !rs.every(isResource)) {
        fail('invalidResources');
      }
      const need = emptyCounts();
      for (const r of rs) need[r]++;
      if (!hasAtLeast(s.bank, need)) fail('bankEmpty');
      for (const r of rs) takeFromBank(ctx, seat, r, 1);
      break;
    }
    case 'marketDay': {
      const r = play.resource;
      if (!isResource(r)) fail('invalidResources');
      let amount = 0;
      for (const other of seatsInTurnOrder(s)) {
        if (other === seat) continue;
        if (s.players[other].resources[r] > 0) {
          s.players[other].resources[r]--;
          p.resources[r]++;
          amount++;
        }
      }
      ctx.events.push({ type: 'marketDayCollected', seat, resource: r, amount });
      break;
    }
    default:
      fail('cardNotPlayable');
  }
  p.devCards.splice(idx, 1);
  p.playedDevCards.push(play.card);
  s.devCardsPlayedThisTurn++;
  ctx.events.push({ type: 'devCardPlayed', seat, play });
  updateAwards(ctx);
}

function handleMain(ctx: Ctx, seat: Seat, action: Action): void {
  const s = ctx.s;
  if (seat !== s.current) fail('notYourTurn');
  if (action.type === 'playDevCard') return playDevCard(ctx, seat, action.play);
  if (s.phase === 'roll') {
    if (action.type !== 'rollDice') fail('mustRollFirst');
    return rollDice(ctx, seat);
  }
  const p = s.players[seat];
  switch (action.type) {
    case 'rollDice':
      return fail('alreadyRolled');
    case 'buildPath': {
      const e = action.edge;
      if (!Number.isInteger(e) || e < 0 || e >= s.paths.length || !isLegalPathEdge(s, seat, e)) {
        fail('illegalEdge');
      }
      if (piecesLeft(s, seat).path <= 0) fail('noPiecesLeft');
      let free = true;
      if (p.freePathsTurn > 0) p.freePathsTurn--;
      else if (p.freePathsSeason > 0) p.freePathsSeason--;
      else {
        pay(ctx, seat, costOf(s, 'path'));
        free = false;
      }
      s.paths[e] = seat;
      ctx.events.push({ type: 'built', seat, piece: 'path', at: e, free });
      updateAwards(ctx);
      return;
    }
    case 'buildHouse': {
      if (!legalHouseVertices(s, seat).includes(action.vertex)) fail('illegalVertex');
      if (piecesLeft(s, seat).house <= 0) fail('noPiecesLeft');
      pay(ctx, seat, costOf(s, 'house'));
      s.buildings[action.vertex] = { owner: seat, type: 'house' };
      ctx.events.push({ type: 'built', seat, piece: 'house', at: action.vertex });
      updateAwards(ctx);
      return;
    }
    case 'upgradeMansion':
    case 'upgradeDairy': {
      const type = action.type === 'upgradeMansion' ? 'mansion' : 'dairy';
      const legal =
        type === 'mansion' ? legalMansionVertices(s, seat) : legalDairyVertices(s, seat);
      if (!legal.includes(action.vertex)) fail('illegalVertex');
      if (piecesLeft(s, seat)[type] <= 0) fail('noPiecesLeft');
      pay(ctx, seat, costOf(s, type));
      s.buildings[action.vertex] = { owner: seat, type };
      ctx.events.push({ type: 'built', seat, piece: type, at: action.vertex });
      return;
    }
    case 'buyDevCard': {
      if (s.devDeck.length === 0) fail('deckEmpty');
      pay(ctx, seat, costOf(s, 'devCard'));
      const card = s.devDeck.pop()!;
      p.newDevCards.push(card);
      ctx.events.push({ type: 'devCardBought', seat, card });
      return;
    }
    case 'bankTrade': {
      const { give, get } = action;
      if (!isResource(give) || !isResource(get) || give === get) fail('invalidResources');
      const ratio = bankTradeRatio(s, seat, give);
      if (s.bank[get] < 1) fail('bankEmpty');
      pay(ctx, seat, toCounts({ [give]: ratio }));
      takeFromBank(ctx, seat, get, 1);
      ctx.events.push({ type: 'bankTraded', seat, give, giveAmount: ratio, get });
      return;
    }
    case 'dairyTrade': {
      const d = s.config.dairy;
      if (!ownsDairy(s, seat)) fail('noDairy');
      if (!isResource(action.get) || action.get === 'sheep') fail('invalidResources');
      if (s.bank[action.get] < d.tradeGet) fail('bankEmpty');
      pay(ctx, seat, toCounts({ sheep: d.tradeGiveSheep }));
      takeFromBank(ctx, seat, action.get, d.tradeGet);
      ctx.events.push({ type: 'dairyTraded', seat, get: action.get });
      return;
    }
    case 'caravanTrade': {
      if (activeEvent(s) !== 'caravan') fail('eventNotActive');
      const give = toCounts(s.config.events.caravan.give);
      const get = toCounts(s.config.events.caravan.get);
      if (!hasAtLeast(s.bank, get)) fail('bankEmpty');
      pay(ctx, seat, give);
      for (const r of RESOURCES) if (get[r] > 0) takeFromBank(ctx, seat, r, get[r]);
      ctx.events.push({ type: 'caravanTraded', seat });
      return;
    }
    case 'offerTrade': {
      const { give, get, to } = action;
      if (!isValidCounts(give) || !isValidCounts(get)) fail('invalidResources');
      if (totalCount(give) === 0 || totalCount(get) === 0) fail('emptyOffer');
      if (s.tradeOffersThisTurn >= s.config.maxTradeOffersPerTurn) fail('tooManyOffers');
      if (!hasAtLeast(p.resources, give)) fail('cannotAfford');
      const n = s.players.length;
      if (
        !Array.isArray(to) ||
        to.length === 0 ||
        new Set(to).size !== to.length ||
        to.some((t) => !Number.isInteger(t) || t < 0 || t >= n || t === seat)
      ) {
        fail('invalidTargets');
      }
      s.tradeOffer = {
        from: seat,
        give: { ...give },
        get: { ...get },
        to: [...to].sort((a, b) => a - b),
        rejected: [],
      };
      s.tradeOffersThisTurn++;
      ctx.events.push({ type: 'tradeOffered', offer: { ...s.tradeOffer } });
      return;
    }
    case 'contributeImece': {
      if (activeEvent(s) !== 'imece') fail('eventNotActive');
      if (!isResource(action.resource)) fail('invalidResources');
      pay(ctx, seat, toCounts({ [action.resource]: 1 }));
      const ss = s.seasonState!;
      ss.imece[seat]++;
      ctx.events.push({
        type: 'imeceContributed',
        seat,
        resource: action.resource,
        total: ss.imece[seat],
      });
      return;
    }
    case 'endTurn':
      return endTurn(ctx);
    default:
      fail('invalidAction');
  }
}

function dispatch(ctx: Ctx, seat: Seat, action: Action): void {
  const s = ctx.s;
  if (s.phase === 'gameOver') fail('gameOver');
  if (s.pending.length > 0) return handlePending(ctx, seat, action);
  if (s.tradeOffer) return handleTradeResponse(ctx, seat, action);
  if (s.phase === 'setup') return handleSetup(ctx, seat, action);
  return handleMain(ctx, seat, action);
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function applyAction(state: GameState, action: Action): ApplyResult {
  if (!action || typeof action !== 'object' || typeof action.type !== 'string') {
    return { ok: false, error: 'invalidAction' };
  }
  const seat = seatOf(state, action.player);
  if (seat < 0) return { ok: false, error: 'unknownPlayer' };
  const s = cloneState(state);
  const ctx: Ctx = { s, rng: new Rng(state.rng), events: [], topo: topologyOf(state) };
  try {
    dispatch(ctx, seat, action);
    normalizePending(ctx);
    if (seat === s.current) checkWin(ctx);
  } catch (e) {
    if (e instanceof RuleError) return { ok: false, error: e.message };
    if (e instanceof TypeError) return { ok: false, error: 'invalidAction' };
    throw e;
  }
  s.rng = ctx.rng.state;
  s.step = state.step + 1;
  return { ok: true, state: s, events: ctx.events };
}

/** Ids of players the game is currently waiting on. */
export function getWaitingPlayers(s: RulesView): PlayerId[] {
  return waitingSeats(s).map((seat) => s.players[seat].id);
}

function multisetsOfSize(have: ResourceCounts, k: number): ResourceCounts[] {
  const out: ResourceCounts[] = [];
  const cur = emptyCounts();
  const rec = (i: number, left: number) => {
    if (i === RESOURCES.length) {
      if (left === 0) out.push({ ...cur });
      return;
    }
    const r = RESOURCES[i];
    for (let c = Math.min(have[r], left); c >= 0; c--) {
      cur[r] = c;
      rec(i + 1, left - c);
    }
    cur[r] = 0;
  };
  rec(0, k);
  return out;
}

function devCardActions(s: RulesView, seat: Seat, player: PlayerId): Action[] {
  if (!canPlayDevCardNow(s, seat)) return [];
  const out: Action[] = [];
  for (const card of playableDevCards(s, seat)) {
    switch (card) {
      case 'shepherdDog':
        for (const hex of legalWolfHexes(s, 0)) {
          const victims = stealCandidates(s, hex, seat);
          if (victims.length === 0) {
            out.push({ player, type: 'playDevCard', play: { card, hex, victim: null } });
          }
          for (const victim of victims) {
            out.push({ player, type: 'playDevCard', play: { card, hex, victim } });
          }
        }
        break;
      case 'pickaxe':
        out.push({ player, type: 'playDevCard', play: { card } });
        break;
      case 'abundance':
        for (let i = 0; i < RESOURCES.length; i++) {
          for (let j = i; j < RESOURCES.length; j++) {
            const need = emptyCounts();
            need[RESOURCES[i]]++;
            need[RESOURCES[j]]++;
            if (hasAtLeast(s.bank, need)) {
              out.push({
                player,
                type: 'playDevCard',
                play: { card, resources: [RESOURCES[i], RESOURCES[j]] },
              });
            }
          }
        }
        break;
      case 'marketDay':
        for (const resource of RESOURCES) {
          out.push({ player, type: 'playDevCard', play: { card, resource } });
        }
        break;
      default:
        break;
    }
  }
  return out;
}

/**
 * All legal actions for a player. Works on the full state or on that player's
 * own view. Player-to-player offers are open-ended; only simple 1:1 offers to
 * everybody are listed, but any valid offer is accepted by applyAction.
 */
export function getLegalActions(s: RulesView, playerId: PlayerId): Action[] {
  const seat = seatOf(s, playerId);
  if (seat < 0 || s.phase === 'gameOver') return [];
  const player = playerId;
  const out: Action[] = [];

  if (s.pending.length > 0) {
    const item = activePendingFor(s, seat);
    if (!item) return [];
    switch (item.kind) {
      case 'discard':
        for (const resources of multisetsOfSize(
          (s.players[seat].resources as ResourceCounts) ?? emptyCounts(),
          item.count,
        )) {
          out.push({ player, type: 'discard', resources });
        }
        break;
      case 'pick':
        for (const resource of RESOURCES) {
          if (s.bank[resource] > 0) out.push({ player, type: 'pickResource', resource });
        }
        break;
      case 'moveWolf':
        for (const hex of legalWolfHexes(s, item.wolfIndex)) {
          const victims = stealCandidates(s, hex, seat);
          if (victims.length === 0) out.push({ player, type: 'moveWolf', hex, victim: null });
          for (const victim of victims) out.push({ player, type: 'moveWolf', hex, victim });
        }
        break;
      case 'placeFountain':
        for (const hex of legalFountainHexes(s)) out.push({ player, type: 'placeFountain', hex });
        break;
    }
    return out;
  }

  if (s.tradeOffer) {
    const offer = s.tradeOffer;
    if (seat === offer.from) out.push({ player, type: 'cancelTrade' });
    if (offer.to.includes(seat) && !offer.rejected.includes(seat)) {
      const res = s.players[seat].resources;
      if (res && hasAtLeast(res, offer.get))
        out.push({ player, type: 'respondTrade', accept: true });
      out.push({ player, type: 'respondTrade', accept: false });
    }
    return out;
  }

  if (s.phase === 'setup') {
    const setup = s.setup!;
    if (seat !== setup.order[setup.step]) return [];
    if (setup.expect === 'house') {
      for (const vertex of legalSetupHouseVertices(s))
        out.push({ player, type: 'buildHouse', vertex });
    } else {
      for (const edge of legalSetupPathEdges(s)) out.push({ player, type: 'buildPath', edge });
    }
    return out;
  }

  if (seat !== s.current) return [];
  out.push(...devCardActions(s, seat, player));
  if (s.phase === 'roll') {
    out.push({ player, type: 'rollDice' });
    return out;
  }

  const res = s.players[seat].resources as ResourceCounts;
  const left = piecesLeft(s, seat);
  const p = s.players[seat];
  if (
    left.path > 0 &&
    (p.freePathsTurn > 0 || p.freePathsSeason > 0 || canAfford(s, seat, 'path'))
  ) {
    for (const edge of legalPathEdges(s, seat)) out.push({ player, type: 'buildPath', edge });
  }
  if (left.house > 0 && canAfford(s, seat, 'house')) {
    for (const vertex of legalHouseVertices(s, seat))
      out.push({ player, type: 'buildHouse', vertex });
  }
  if (left.mansion > 0 && canAfford(s, seat, 'mansion')) {
    for (const vertex of legalMansionVertices(s, seat)) {
      out.push({ player, type: 'upgradeMansion', vertex });
    }
  }
  if (left.dairy > 0 && canAfford(s, seat, 'dairy')) {
    for (const vertex of legalDairyVertices(s, seat))
      out.push({ player, type: 'upgradeDairy', vertex });
  }
  if (devDeckCount(s) > 0 && canAfford(s, seat, 'devCard'))
    out.push({ player, type: 'buyDevCard' });

  for (const give of RESOURCES) {
    const ratio = bankTradeRatio(s, seat, give);
    if (res[give] < ratio) continue;
    for (const get of RESOURCES) {
      if (get !== give && s.bank[get] > 0) out.push({ player, type: 'bankTrade', give, get });
    }
  }
  if (ownsDairy(s, seat) && res.sheep >= s.config.dairy.tradeGiveSheep) {
    for (const get of RESOURCES) {
      if (get !== 'sheep' && s.bank[get] >= s.config.dairy.tradeGet) {
        out.push({ player, type: 'dairyTrade', get });
      }
    }
  }
  const ev = activeEvent(s);
  if (ev === 'caravan') {
    const give = toCounts(s.config.events.caravan.give);
    const get = toCounts(s.config.events.caravan.get);
    if (hasAtLeast(res, give) && hasAtLeast(s.bank, get))
      out.push({ player, type: 'caravanTrade' });
  }
  if (ev === 'imece') {
    for (const resource of RESOURCES) {
      if (res[resource] > 0) out.push({ player, type: 'contributeImece', resource });
    }
  }
  if (s.tradeOffersThisTurn < s.config.maxTradeOffersPerTurn) {
    const others = s.players.map((_, i) => i).filter((i) => i !== seat);
    for (const give of RESOURCES) {
      if (res[give] < 1) continue;
      for (const get of RESOURCES) {
        if (get === give) continue;
        out.push({
          player,
          type: 'offerTrade',
          give: toCounts({ [give]: 1 }),
          get: toCounts({ [get]: 1 }),
          to: others,
        });
      }
    }
  }
  out.push({ player, type: 'endTurn' });
  return out;
}

function devDeckCount(s: RulesView): number {
  return 'devDeck' in s ? s.devDeck.length : s.devDeckCount;
}

/** Final or current score breakdown (requires full state for hidden points). */
export function scoreBreakdown(s: GameState) {
  return s.players.map((_, seat) => {
    const b = { house: 0, mansion: 0, dairy: 0 };
    for (const x of s.buildings) if (x && x.owner === seat) b[x.type]++;
    return {
      seat,
      ...b,
      longestPath: s.awards.longestPath === seat,
      strongestFold: s.awards.strongestFold === seat,
      vpCards: (hiddenPoints(s, seat) ?? 0) / s.config.points.vpCard,
      visible: visiblePoints(s, seat),
      total: totalPoints(s, seat) ?? 0,
    };
  });
}
