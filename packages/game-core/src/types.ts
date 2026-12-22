// Core type definitions. Everything in GameState is plain JSON data
// (no classes, Maps or Sets) so it can be serialized, stored and sent over the wire.

import type { GameConfig } from './config';

export type Resource = 'lumber' | 'brick' | 'sheep' | 'wheat' | 'copper';
export const RESOURCES: readonly Resource[] = ['lumber', 'brick', 'sheep', 'wheat', 'copper'];

export type Terrain = 'forest' | 'clay' | 'pasture' | 'field' | 'mountain' | 'steppe';
export const TERRAINS: readonly Terrain[] = [
  'forest',
  'clay',
  'pasture',
  'field',
  'mountain',
  'steppe',
];

export type ResourceCounts = Record<Resource, number>;

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type GameMode = 'full' | 'basic';

export type BuildingType = 'house' | 'mansion' | 'dairy';
export type PieceType = 'path' | BuildingType;
export type CostKey = 'path' | 'house' | 'mansion' | 'dairy' | 'devCard';

export type DevCardType =
  | 'shepherdDog'
  | 'pickaxe'
  | 'abundance'
  | 'marketDay'
  | 'vpOven'
  | 'vpMill'
  | 'vpCoffeehouse'
  | 'vpSchool'
  | 'vpBathhouse';

export const VP_CARDS: readonly DevCardType[] = [
  'vpOven',
  'vpMill',
  'vpCoffeehouse',
  'vpSchool',
  'vpBathhouse',
];

export type EventCardType =
  | 'fertileRain'
  | 'fair'
  | 'travelingCraftsman'
  | 'springFestival'
  | 'caravan'
  | 'hail'
  | 'drought'
  | 'harshWinter'
  | 'wolfPack'
  | 'wedding'
  | 'headman'
  | 'imece';

export type HarborType = 'generic' | Resource;
export type AwardType = 'longestPath' | 'strongestFold';

/** Seat index of a player inside GameState.players. */
export type Seat = number;
/** Public, stable identifier of a player (e.g. a session or user id). */
export type PlayerId = string;

export interface HexTile {
  terrain: Terrain;
  /** Dice number token, null for steppe. */
  number: number | null;
}

export interface Harbor {
  edge: number;
  type: HarborType;
}

export interface Building {
  owner: Seat;
  type: BuildingType;
}

export interface Fountain {
  hex: number;
  /** Seats that contributed enough to the imece that built this fountain. */
  contributors: Seat[];
}

export interface PlayerState {
  id: PlayerId;
  name: string;
  resources: ResourceCounts;
  /** Development cards that may be played (bought in an earlier turn). Includes VP cards. */
  devCards: DevCardType[];
  /** Development cards bought during the current turn. */
  newDevCards: DevCardType[];
  /** Cards that have been played and lie face-up in front of the player. */
  playedDevCards: DevCardType[];
  playedDogs: number;
  /** Free paths from a pickaxe card, expire at end of turn. */
  freePathsTurn: number;
  /** Free paths from a season event, expire at end of season. */
  freePathsSeason: number;
}

export type PendingItem =
  | { kind: 'discard'; seat: Seat; count: number; reason: 'wolf' | 'harshWinter' }
  | { kind: 'pick'; seat: Seat; count: number; reason: 'cheese' | 'springFestival' | 'headman' }
  | { kind: 'moveWolf'; seat: Seat; wolfIndex: number }
  | { kind: 'placeFountain'; seat: Seat; contributors: Seat[] };

export interface TradeOffer {
  from: Seat;
  give: ResourceCounts;
  get: ResourceCounts;
  to: Seat[];
  /** Seats in `to` that have already rejected. */
  rejected: Seat[];
}

export interface SeasonState {
  /** Total number of seasons started so far (0-based index of the current season). */
  index: number;
  season: Season;
  event: EventCardType | null;
  /** Hexes that do not produce this season (hail). */
  blockedHexes: number[];
  headman: Seat | null;
  /** Imece contributions per seat. */
  imece: number[];
  /**
   * Turn number at which the next season starts (rotating seasons). Absent in
   * saves from older versions and with `rotateStart: false`: seasons then change
   * at round boundaries.
   */
  endsAtTurn?: number;
}

export type Phase = 'setup' | 'roll' | 'main' | 'gameOver';

export interface SetupState {
  /** Snake order of seats, each entry places one house + one path. */
  order: Seat[];
  step: number;
  expect: 'house' | 'path';
  lastHouse: number | null;
}

export interface GameState {
  version: 1;
  config: GameConfig;
  mode: GameMode;
  seed: string;
  /** Internal RNG state (mulberry32). Hidden from players. */
  rng: number;
  /** Number of actions applied so far. */
  step: number;
  hexes: HexTile[];
  harbors: Harbor[];
  /** Building per vertex index, null when empty. */
  buildings: (Building | null)[];
  /** Path owner per edge index, null when empty. */
  paths: (Seat | null)[];
  fountains: Fountain[];
  /** Hex indices of wolves; index 0 is the permanent wolf. */
  wolves: number[];
  players: PlayerState[];
  bank: ResourceCounts;
  devDeck: DevCardType[];
  eventDeck: EventCardType[];
  eventDiscard: EventCardType[];
  phase: Phase;
  setup: SetupState | null;
  current: Seat;
  /** Main-phase round counter, starting at 0. */
  round: number;
  turn: number;
  dice: [number, number] | null;
  devCardsPlayedThisTurn: number;
  tradeOffersThisTurn: number;
  pending: PendingItem[];
  tradeOffer: TradeOffer | null;
  seasonState: SeasonState | null;
  awards: Record<AwardType, Seat | null>;
  winner: Seat | null;
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

interface ActionBase {
  player: PlayerId;
}

export type DevCardPlay =
  | { card: 'shepherdDog'; hex: number; victim: Seat | null }
  | { card: 'pickaxe' }
  | { card: 'abundance'; resources: [Resource, Resource] }
  | { card: 'marketDay'; resource: Resource };

export type Action = ActionBase &
  (
    | { type: 'buildHouse'; vertex: number }
    | { type: 'buildPath'; edge: number }
    | { type: 'upgradeMansion'; vertex: number }
    | { type: 'upgradeDairy'; vertex: number }
    | { type: 'buyDevCard' }
    | { type: 'playDevCard'; play: DevCardPlay }
    | { type: 'rollDice' }
    | { type: 'discard'; resources: ResourceCounts }
    | { type: 'moveWolf'; hex: number; victim: Seat | null }
    | { type: 'pickResource'; resource: Resource }
    | { type: 'bankTrade'; give: Resource; get: Resource }
    | { type: 'dairyTrade'; get: Resource }
    | { type: 'caravanTrade' }
    | { type: 'offerTrade'; give: ResourceCounts; get: ResourceCounts; to: Seat[] }
    | { type: 'respondTrade'; accept: boolean }
    | { type: 'cancelTrade' }
    | { type: 'contributeImece'; resource: Resource }
    | { type: 'placeFountain'; hex: number }
    | { type: 'endTurn' }
  );

export type ActionType = Action['type'];

// ---------------------------------------------------------------------------
// Events (returned by applyAction; used for logs, animations and statistics)
// ---------------------------------------------------------------------------

export type GameEvent =
  | { type: 'gameStarted' }
  | { type: 'built'; seat: Seat; piece: PieceType; at: number; free?: boolean }
  | { type: 'setupResources'; seat: Seat; resources: ResourceCounts }
  | { type: 'diceRolled'; seat: Seat; dice: [number, number] }
  | {
      type: 'produced';
      /** Resources received per seat. */
      gains: ResourceCounts[];
      /** Resources that could not be paid because the bank ran out. */
      shortage: Resource[];
      /** Hexes that would have produced but were blocked (wolf, season, event). */
      blockedHexes: number[];
    }
  | { type: 'cheese'; seat: Seat; picks: number }
  | { type: 'discarded'; seat: Seat; resources: ResourceCounts }
  | { type: 'wolfMoved'; seat: Seat; hex: number; wolfIndex: number }
  /** `resource` is hidden from uninvolved players in their view. */
  | { type: 'stolen'; thief: Seat; victim: Seat; resource: Resource | null; reason: string }
  | { type: 'devCardBought'; seat: Seat; card: DevCardType | null }
  | { type: 'devCardPlayed'; seat: Seat; play: DevCardPlay }
  | { type: 'marketDayCollected'; seat: Seat; resource: Resource; amount: number }
  | { type: 'picked'; seat: Seat; resource: Resource; reason: string }
  | { type: 'bankTraded'; seat: Seat; give: Resource; giveAmount: number; get: Resource }
  | { type: 'dairyTraded'; seat: Seat; get: Resource }
  | { type: 'caravanTraded'; seat: Seat }
  | { type: 'tradeOffered'; offer: TradeOffer }
  | { type: 'tradeRejected'; seat: Seat }
  | { type: 'tradeAccepted'; from: Seat; to: Seat; give: ResourceCounts; get: ResourceCounts }
  | { type: 'tradeClosed'; reason: 'cancelled' | 'allRejected' | 'turnEnded' }
  | { type: 'imeceContributed'; seat: Seat; resource: Resource; total: number }
  | { type: 'fountainPlaced'; seat: Seat; hex: number; contributors: Seat[] }
  | { type: 'seasonStarted'; season: Season; index: number; event: EventCardType | null }
  | { type: 'seasonEnded'; season: Season; event: EventCardType | null }
  | { type: 'eventPaid'; seat: Seat; resource: Resource; reason: string }
  | { type: 'headmanChosen'; seat: Seat }
  | { type: 'hailStruck'; hex: number }
  | { type: 'awardChanged'; award: AwardType; from: Seat | null; to: Seat | null }
  | { type: 'turnStarted'; seat: Seat; round: number; turn: number }
  | { type: 'turnEnded'; seat: Seat }
  | { type: 'gameOver'; winner: Seat; points: number[] };

export type ApplyResult =
  { ok: true; state: GameState; events: GameEvent[] } | { ok: false; error: string };
