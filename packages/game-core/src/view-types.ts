import type { DevCardType, GameState, PlayerId, ResourceCounts, Seat } from './types';

/** A player as seen by one viewer. Hidden fields are null for other players. */
export interface PublicPlayer {
  id: PlayerId;
  name: string;
  /** Own resources; null for other players. */
  resources: ResourceCounts | null;
  resourceCount: number;
  /** Own playable dev cards; null for other players. */
  devCards: DevCardType[] | null;
  /** Own dev cards bought this turn; null for other players. */
  newDevCards: DevCardType[] | null;
  devCardCount: number;
  playedDevCards: DevCardType[];
  playedDogs: number;
  freePathsTurn: number;
  freePathsSeason: number;
  visiblePoints: number;
  /** Visible + hidden points; only known for the viewer (and at game end). */
  totalPoints: number | null;
  longestPath: number;
}

/** What one player is allowed to know. No RNG state, no deck order, no foreign hands. */
export interface PlayerView extends Omit<
  GameState,
  'rng' | 'devDeck' | 'eventDeck' | 'players' | 'seed'
> {
  /** Viewer seat, null for spectators. */
  me: Seat | null;
  players: PublicPlayer[];
  devDeckCount: number;
  eventDeckCount: number;
}
