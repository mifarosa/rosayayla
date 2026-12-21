// Per-player views: strip everything a player must not know (other hands,
// other dev cards, deck orders, RNG state and seed).

import { totalCount } from './resources';
import { hiddenPoints, longestPathLength, seatOf, visiblePoints } from './rules/queries';
import type { GameEvent, GameState, PlayerId, Seat } from './types';
import type { PlayerView, PublicPlayer } from './view-types';

export type { PlayerView, PublicPlayer } from './view-types';

/**
 * Builds the view for `playerId`. Pass null (or an unknown id) for a spectator view.
 * After the game is over all hidden points are revealed.
 */
export function getPlayerView(state: GameState, playerId: PlayerId | null): PlayerView {
  const me = playerId === null ? -1 : seatOf(state, playerId);
  const reveal = state.phase === 'gameOver';
  const players: PublicPlayer[] = state.players.map((p, seat) => {
    const own = seat === me;
    const hidden = hiddenPoints(state, seat) ?? 0;
    const visible = visiblePoints(state, seat);
    return {
      id: p.id,
      name: p.name,
      resources: own ? { ...p.resources } : null,
      resourceCount: totalCount(p.resources),
      devCards: own ? p.devCards.slice() : null,
      newDevCards: own ? p.newDevCards.slice() : null,
      devCardCount: p.devCards.length + p.newDevCards.length,
      playedDevCards: p.playedDevCards.slice(),
      playedDogs: p.playedDogs,
      freePathsTurn: p.freePathsTurn,
      freePathsSeason: p.freePathsSeason,
      visiblePoints: visible,
      totalPoints: own || reveal ? visible + hidden : null,
      longestPath: longestPathLength(state, seat),
    };
  });
  return {
    version: state.version,
    config: state.config,
    mode: state.mode,
    step: state.step,
    hexes: state.hexes,
    harbors: state.harbors,
    buildings: state.buildings.slice(),
    paths: state.paths.slice(),
    fountains: state.fountains.map((f) => ({ hex: f.hex, contributors: f.contributors.slice() })),
    wolves: state.wolves.slice(),
    players,
    bank: { ...state.bank },
    devDeckCount: state.devDeck.length,
    eventDeckCount: state.eventDeck.length,
    eventDiscard: state.eventDiscard.slice(),
    phase: state.phase,
    setup: state.setup ? { ...state.setup, order: state.setup.order.slice() } : null,
    current: state.current,
    round: state.round,
    turn: state.turn,
    dice: state.dice ? [state.dice[0], state.dice[1]] : null,
    devCardsPlayedThisTurn: state.devCardsPlayedThisTurn,
    tradeOffersThisTurn: state.tradeOffersThisTurn,
    pending: state.pending.map((p) => ({ ...p })),
    tradeOffer: state.tradeOffer
      ? {
          ...state.tradeOffer,
          give: { ...state.tradeOffer.give },
          get: { ...state.tradeOffer.get },
          to: state.tradeOffer.to.slice(),
          rejected: state.tradeOffer.rejected.slice(),
        }
      : null,
    seasonState: state.seasonState
      ? {
          ...state.seasonState,
          blockedHexes: state.seasonState.blockedHexes.slice(),
          imece: state.seasonState.imece.slice(),
        }
      : null,
    awards: { ...state.awards },
    winner: state.winner,
    me: me >= 0 ? me : null,
  };
}

/** Removes secret details from events before showing them to `viewer` (null = spectator). */
export function filterEventsForSeat(events: GameEvent[], viewer: Seat | null): GameEvent[] {
  return events.map((e) => {
    if (e.type === 'stolen' && viewer !== e.thief && viewer !== e.victim) {
      return { ...e, resource: null };
    }
    if (e.type === 'devCardBought' && viewer !== e.seat) {
      return { ...e, card: null };
    }
    return e;
  });
}
