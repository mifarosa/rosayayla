// Bot registry. `random`, `greedy` and `dairyFocused` are strategy bots used by
// the simulator; `easy`, `normal` and `hard` are the opponents offered in the game.

import { getLegalActions } from '../engine';
import { hashString, Rng } from '../rng';
import type { Action } from '../types';
import type { PlayerView } from '../view-types';
import { heuristicDecide, PROFILES, type BotProfile } from './heuristic';

export const BOT_KINDS = ['random', 'greedy', 'dairyFocused', 'easy', 'normal', 'hard'] as const;
export type BotKind = (typeof BOT_KINDS)[number];

export function isBotKind(x: unknown): x is BotKind {
  return typeof x === 'string' && (BOT_KINDS as readonly string[]).includes(x);
}

export { PROFILES, heuristicDecide, type BotProfile };

/** Deterministic per-decision RNG derived from the bot seed, the game step and the seat. */
export function botRng(view: PlayerView, seed: string | number): Rng {
  return new Rng(hashString(`${seed}:${view.step}:${view.me}`));
}

const BUILD_TYPES = new Set([
  'buildHouse',
  'buildPath',
  'upgradeMansion',
  'upgradeDairy',
  'buyDevCard',
]);

function randomDecide(view: PlayerView, rng: Rng): Action {
  const id = view.players[view.me!].id;
  const legal = getLegalActions(view, id).filter((a) => a.type !== 'offerTrade');
  if (legal.length === 0) throw new Error('no legal actions');
  const builds = legal.filter((a) => BUILD_TYPES.has(a.type));
  if (builds.length > 0 && rng.next() < 0.7) return rng.pick(builds);
  const trades = legal.filter((a) => a.type === 'bankTrade');
  if (trades.length > 0 && rng.next() < 0.15) return rng.pick(trades);
  const end = legal.find((a) => a.type === 'endTurn');
  if (end && rng.next() < 0.8) return end;
  return rng.pick(legal);
}

/** Chooses an action for the viewing player. Pure and deterministic. */
export function botDecide(kind: BotKind, view: PlayerView, seed: string | number = 0): Action {
  const rng = botRng(view, seed);
  if (kind === 'random') return randomDecide(view, rng);
  return heuristicDecide(view, PROFILES[kind], rng);
}

/**
 * Action taken on a player's behalf when their turn timer runs out: declines
 * offers, rolls, ends the turn, and resolves anything mandatory (discards, wolf,
 * picks, setup placements) at random. Pure and deterministic.
 */
export function autoDecide(view: PlayerView, seed: string | number = 0): Action {
  const id = view.players[view.me!].id;
  const legal = getLegalActions(view, id);
  if (legal.length === 0) throw new Error('no legal actions');
  const preferred =
    legal.find((a) => a.type === 'respondTrade' && !a.accept) ??
    legal.find((a) => a.type === 'cancelTrade') ??
    legal.find((a) => a.type === 'rollDice') ??
    legal.find((a) => a.type === 'endTurn');
  if (preferred) return preferred;
  return botRng(view, seed).pick(legal.filter((a) => a.type !== 'offerTrade'));
}
