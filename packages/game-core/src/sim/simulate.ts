// Headless game runner and statistics aggregation (pure, no Node APIs).
// The CLI in scripts/sim-cli.ts drives this from worker threads.

import { botDecide, type BotKind } from '../bots';
import type { DeepPartial, GameConfig } from '../config';
import { applyAction, createGame, getLegalActions } from '../engine';
import { emptyCounts } from '../resources';
import { waitingSeats, visiblePoints, totalPoints } from '../rules/queries';
import type {
  Action,
  EventCardType,
  GameEvent,
  GameMode,
  GameState,
  ResourceCounts,
  Seat,
} from '../types';
import { RESOURCES } from '../types';
import { getPlayerView } from '../view';

export interface SimGameOptions {
  seed: string | number;
  bots: BotKind[];
  mode: GameMode;
  config?: DeepPartial<GameConfig>;
  board?: 'random' | 'starter';
  /** Stop the game (no winner) after this many rounds. */
  maxRounds?: number;
  /** Called after every applied action (used by fuzz tests for invariants). */
  onStep?: (state: GameState, action: Action, events: GameEvent[]) => void;
}

export interface EventSeasonRecord {
  event: EventCardType | null;
  produced: number;
  rounds: number;
  /** Seat that benefited (headman, wedding host), if any. */
  beneficiary: Seat | null;
}

export interface SimGameResult {
  seed: string;
  bots: BotKind[];
  winner: Seat | null;
  rounds: number;
  turns: number;
  steps: number;
  points: number[];
  visiblePoints: number[];
  houses: number[];
  mansions: number[];
  dairies: number[];
  devCardsBought: number[];
  production: ResourceCounts;
  productionBySeat: ResourceCounts[];
  cheesePicks: number;
  bankTrades: number;
  playerTrades: number;
  seasons: EventSeasonRecord[];
  awards: { longestPath: Seat | null; strongestFold: Seat | null };
  forcedEndTurns: number;
  illegalBotActions: number;
}

const MAX_ACTIONS_PER_TURN = 150;

export function simulateGame(opts: SimGameOptions): SimGameResult {
  const n = opts.bots.length;
  const players = opts.bots.map((b, i) => ({ id: `p${i}`, name: `${b}-${i}` }));
  let state = createGame({
    players,
    mode: opts.mode,
    seed: opts.seed,
    config: opts.config,
    board: opts.board,
  });
  const maxRounds = opts.maxRounds ?? 120;
  const production = emptyCounts();
  const productionBySeat = Array.from({ length: n }, emptyCounts);
  const devCardsBought = Array.from({ length: n }, () => 0);
  let cheesePicks = 0;
  let bankTrades = 0;
  let playerTrades = 0;
  let forcedEndTurns = 0;
  let illegalBotActions = 0;
  const seasons: EventSeasonRecord[] = [];
  let actionsThisTurn = 0;
  let lastTurn = -1;
  let seasonStartRound = 0;

  const record = (events: GameEvent[]) => {
    for (const e of events) {
      switch (e.type) {
        case 'produced':
          e.gains.forEach((g, seat) => {
            for (const r of RESOURCES) {
              production[r] += g[r];
              productionBySeat[seat][r] += g[r];
              if (seasons.length) seasons[seasons.length - 1].produced += g[r];
            }
          });
          break;
        case 'cheese':
          cheesePicks += e.picks;
          break;
        case 'devCardBought':
          devCardsBought[e.seat]++;
          break;
        case 'bankTraded':
          bankTrades++;
          break;
        case 'tradeAccepted':
          playerTrades++;
          break;
        case 'seasonStarted':
          if (seasons.length) seasons[seasons.length - 1].rounds = state.round - seasonStartRound;
          seasonStartRound = state.round;
          seasons.push({ event: e.event, produced: 0, rounds: 0, beneficiary: null });
          break;
        case 'headmanChosen':
          if (seasons.length) seasons[seasons.length - 1].beneficiary = e.seat;
          break;
        case 'stolen':
          if (e.reason === 'wedding' && seasons.length) {
            seasons[seasons.length - 1].beneficiary = e.thief;
          }
          break;
        default:
          break;
      }
    }
  };

  const apply = (action: Action): boolean => {
    const res = applyAction(state, action);
    if (!res.ok) return false;
    state = res.state;
    record(res.events);
    opts.onStep?.(state, action, res.events);
    return true;
  };

  while (state.phase !== 'gameOver' && state.round < maxRounds) {
    if (state.turn !== lastTurn) {
      lastTurn = state.turn;
      actionsThisTurn = 0;
    }
    actionsThisTurn++;
    const seat = waitingSeats(state)[0];
    const id = state.players[seat].id;
    if (actionsThisTurn > MAX_ACTIONS_PER_TURN && state.pending.length === 0) {
      forcedEndTurns++;
      const forced: Action = state.tradeOffer
        ? { player: state.players[state.tradeOffer.from].id, type: 'cancelTrade' }
        : { player: state.players[state.current].id, type: 'endTurn' };
      if (apply(forced)) continue;
    }
    const view = getPlayerView(state, id);
    const action = botDecide(opts.bots[seat], view, `${opts.seed}:${seat}`);
    if (apply(action)) continue;
    illegalBotActions++;
    const legal = getLegalActions(state, id);
    const fallback = legal.find((a) => a.type === 'endTurn') ?? legal[0];
    if (!fallback || !apply(fallback)) {
      throw new Error(
        `Simulation stuck at step ${state.step} (seed ${opts.seed}): ${JSON.stringify(action)}`,
      );
    }
  }
  if (seasons.length) seasons[seasons.length - 1].rounds = state.round - seasonStartRound;

  const count = (type: string) =>
    state.players.map(
      (_, seat) => state.buildings.filter((b) => b && b.owner === seat && b.type === type).length,
    );
  return {
    seed: String(opts.seed),
    bots: opts.bots,
    winner: state.winner,
    rounds: state.round,
    turns: state.turn,
    steps: state.step,
    points: state.players.map((_, i) => totalPoints(state, i) ?? 0),
    visiblePoints: state.players.map((_, i) => visiblePoints(state, i)),
    houses: count('house'),
    mansions: count('mansion'),
    dairies: count('dairy'),
    devCardsBought,
    production,
    productionBySeat,
    cheesePicks,
    bankTrades,
    playerTrades,
    seasons,
    awards: { ...state.awards },
    forcedEndTurns,
    illegalBotActions,
  };
}

// ---------------------------------------------------------------------------
// Aggregation
// ---------------------------------------------------------------------------

export interface SimSummary {
  games: number;
  finished: number;
  mode: GameMode;
  bots: BotKind[];
  avgRounds: number;
  avgTurns: number;
  roundsP10: number;
  roundsP90: number;
  winRateBySeat: number[];
  winRateByStrategy: Record<string, { seats: number; wins: number; rate: number }>;
  avgPointsBySeat: number[];
  upgradeChoice: { mansions: number; dairies: number; mansionShare: number; dairyShare: number };
  upgradesByStrategy: Record<string, { mansionsPerGame: number; dairiesPerGame: number }>;
  avgProductionPerGame: ResourceCounts;
  avgCheesePicksPerGame: number;
  avgBankTradesPerGame: number;
  avgPlayerTradesPerGame: number;
  awards: { longestPathAwarded: number; strongestFoldAwarded: number };
  events: Record<
    string,
    { drawn: number; avgProducedPerRound: number; beneficiaryWinRate: number | null }
  >;
  avgProducedPerRound: number;
  illegalBotActions: number;
  forcedEndTurns: number;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
}

export function summarize(results: SimGameResult[], mode: GameMode): SimSummary {
  const games = results.length;
  const bots = results[0]?.bots ?? [];
  const n = bots.length;
  const finished = results.filter((r) => r.winner !== null);
  const winsBySeat = Array.from({ length: n }, () => 0);
  const pointsBySeat = Array.from({ length: n }, () => 0);
  const strat: Record<string, { seats: number; wins: number; rate: number }> = {};
  const upg: Record<string, { mansions: number; dairies: number; seats: number }> = {};
  let mansions = 0;
  let dairies = 0;
  const prod = emptyCounts();
  let cheese = 0;
  let bank = 0;
  let ptrades = 0;
  let lp = 0;
  let sf = 0;
  let illegal = 0;
  let forced = 0;
  const ev: Record<
    string,
    { drawn: number; produced: number; rounds: number; benWins: number; benCount: number }
  > = {};

  for (const r of results) {
    if (r.winner !== null) winsBySeat[r.winner]++;
    r.bots.forEach((b, seat) => {
      strat[b] ??= { seats: 0, wins: 0, rate: 0 };
      strat[b].seats++;
      if (r.winner === seat) strat[b].wins++;
      upg[b] ??= { mansions: 0, dairies: 0, seats: 0 };
      upg[b].seats++;
      upg[b].mansions += r.mansions[seat];
      upg[b].dairies += r.dairies[seat];
      pointsBySeat[seat] += r.points[seat];
    });
    mansions += r.mansions.reduce((a, b) => a + b, 0);
    dairies += r.dairies.reduce((a, b) => a + b, 0);
    for (const res of RESOURCES) prod[res] += r.production[res];
    cheese += r.cheesePicks;
    bank += r.bankTrades;
    ptrades += r.playerTrades;
    if (r.awards.longestPath !== null) lp++;
    if (r.awards.strongestFold !== null) sf++;
    illegal += r.illegalBotActions;
    forced += r.forcedEndTurns;
    for (const s of r.seasons) {
      const key = s.event ?? 'none';
      ev[key] ??= { drawn: 0, produced: 0, rounds: 0, benWins: 0, benCount: 0 };
      ev[key].drawn++;
      ev[key].produced += s.produced;
      ev[key].rounds += s.rounds;
      if (s.beneficiary !== null) {
        ev[key].benCount++;
        if (r.winner === s.beneficiary) ev[key].benWins++;
      }
    }
  }
  for (const k of Object.keys(strat)) strat[k].rate = strat[k].wins / Math.max(1, strat[k].seats);
  const rounds = results.map((r) => r.rounds).sort((a, b) => a - b);
  const totalUpg = Math.max(1, mansions + dairies);
  const events: SimSummary['events'] = {};
  let allProduced = 0;
  let allRounds = 0;
  for (const v of Object.values(ev)) {
    allProduced += v.produced;
    allRounds += v.rounds;
  }
  const noneRate = allProduced / Math.max(1, allRounds);
  for (const [k, v] of Object.entries(ev)) {
    events[k] = {
      drawn: v.drawn,
      avgProducedPerRound: round2(v.produced / Math.max(1, v.rounds)),
      beneficiaryWinRate: v.benCount ? round2(v.benWins / v.benCount) : null,
    };
  }
  const avgProd = emptyCounts();
  for (const res of RESOURCES) avgProd[res] = round2(prod[res] / Math.max(1, games));
  return {
    games,
    finished: finished.length,
    mode,
    bots,
    avgRounds: round2(rounds.reduce((a, b) => a + b, 0) / Math.max(1, games)),
    avgTurns: round2(results.reduce((a, r) => a + r.turns, 0) / Math.max(1, games)),
    roundsP10: percentile(rounds, 10),
    roundsP90: percentile(rounds, 90),
    winRateBySeat: winsBySeat.map((w) => round3(w / Math.max(1, games))),
    winRateByStrategy: Object.fromEntries(
      Object.entries(strat).map(([k, v]) => [k, { ...v, rate: round3(v.rate) }]),
    ),
    avgPointsBySeat: pointsBySeat.map((p) => round2(p / Math.max(1, games))),
    upgradeChoice: {
      mansions,
      dairies,
      mansionShare: round2(mansions / totalUpg),
      dairyShare: round2(dairies / totalUpg),
    },
    upgradesByStrategy: Object.fromEntries(
      Object.entries(upg).map(([k, v]) => [
        k,
        {
          mansionsPerGame: round2(v.mansions / Math.max(1, v.seats)),
          dairiesPerGame: round2(v.dairies / Math.max(1, v.seats)),
        },
      ]),
    ),
    avgProductionPerGame: avgProd,
    avgCheesePicksPerGame: round2(cheese / Math.max(1, games)),
    avgBankTradesPerGame: round2(bank / Math.max(1, games)),
    avgPlayerTradesPerGame: round2(ptrades / Math.max(1, games)),
    awards: { longestPathAwarded: lp, strongestFoldAwarded: sf },
    events,
    avgProducedPerRound: round2(noneRate),
    illegalBotActions: illegal,
    forcedEndTurns: forced,
  };
}

function round3(x: number): number {
  return Math.round(x * 1000) / 1000;
}

function round2(x: number): number {
  return Math.round(x * 100) / 100;
}
