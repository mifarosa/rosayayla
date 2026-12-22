// Every tunable number of the game lives here. Rule code must read values from
// the resolved config carried inside GameState, never from hard-coded literals.

import type {
  BuildingType,
  CostKey,
  DevCardType,
  EventCardType,
  HarborType,
  Resource,
  Season,
  Terrain,
} from './types';

export type PartialCounts = Partial<Record<Resource, number>>;

export interface GameConfig {
  /** Total points (visible + hidden) needed to win on your own turn. */
  winPoints: number;
  minPlayers: number;
  maxPlayers: number;
  board: {
    /** Number of hexes per row, top to bottom. Adjacent rows must differ by exactly 1. */
    rowLengths: number[];
    terrainCounts: Record<Terrain, number>;
    /** Dice number -> how many tokens. */
    numberTokens: Record<string, number>;
    /** Numbers that may not be placed on adjacent hexes (also not next to each other). */
    noAdjacentNumbers: number[];
    harbors: Record<HarborType, number>;
  };
  terrainResource: Record<Exclude<Terrain, 'steppe'>, Resource>;
  /** Terrain the wolf starts on. */
  wolfStartTerrain: Terrain;
  dice: { count: number; sides: number; wolfRoll: number };
  bankTradeRatio: number;
  harborRatio: { generic: number; special: number };
  bankPerResource: number;
  /** Players holding more than this many resource cards discard half on a wolf roll. */
  handLimit: number;
  costs: Record<CostKey, PartialCounts>;
  /** Costs that replace `costs` during winter (full mode only). */
  winterCosts: Partial<Record<CostKey, PartialCounts>>;
  points: {
    house: number;
    mansion: number;
    dairy: number;
    vpCard: number;
    longestPath: number;
    strongestFold: number;
  };
  /** Base production multiplier per building type. */
  production: Record<BuildingType, number>;
  pieceLimits: { path: number; house: number; mansion: number; dairy: number };
  devCards: Record<DevCardType, number>;
  pickaxePaths: number;
  abundancePicks: number;
  maxDevCardsPerTurn: number;
  longestPathMin: number;
  strongestFoldMin: number;
  dairy: {
    requiredAdjacentTerrain: Terrain;
    /** Free bank picks each time an adjacent pasture produces. */
    cheesePicks: number;
    tradeGiveSheep: number;
    tradeGet: number;
  };
  setup: {
    /** Number of house+path placements per player. */
    rounds: number;
    /** Placement round (1-based) whose house yields starting resources. */
    resourceRound: number;
  };
  seasons: {
    order: Season[];
    roundsPerSeason: number;
    /**
     * When true each season lasts `roundsPerSeason` rounds plus one turn, so every
     * new season (and its village event) starts with the next seat. When false
     * seasons change at round boundaries and always start with seat 0.
     */
    rotateStart: boolean;
    /** Production multipliers per season and terrain (missing = 1, 0 = no production). */
    multipliers: Record<Season, Partial<Record<Terrain, number>>>;
    /** Season in which `winterCosts` apply. */
    costSeason: Season;
  };
  events: {
    counts: Record<EventCardType, number>;
    allowedSeasons: Record<EventCardType, Season[]>;
    fertileRain: { terrain: Terrain; bonus: number };
    fairRatio: number;
    headman: { ratio: number; picksPerTurn: number };
    springFestivalPicks: number;
    craftsmanPaths: number;
    caravan: { give: PartialCounts; get: PartialCounts };
    hail: { terrain: Terrain; hexes: number };
    drought: { terrain: Terrain };
    harshWinter: { pay: Resource; amount: number };
    wolfPackWolves: number;
    wedding: { givers: number; cardsPerGiver: number };
    imece: { minContribution: number; maxFountains: number; fountainBonus: number };
  };
  /** Max player-to-player trade offers per turn (anti-spam). */
  maxTradeOffersPerTurn: number;
  /** Online: seconds per turn before the server acts automatically. */
  turnTimeSeconds: number;
}

export const DEFAULT_CONFIG: GameConfig = {
  winPoints: 12,
  minPlayers: 3,
  maxPlayers: 4,
  board: {
    rowLengths: [3, 4, 5, 6, 5, 4, 3],
    terrainCounts: { steppe: 2, forest: 6, clay: 6, pasture: 6, field: 5, mountain: 5 },
    numberTokens: { 2: 2, 3: 3, 4: 3, 5: 3, 6: 3, 8: 3, 9: 3, 10: 3, 11: 3, 12: 2 },
    noAdjacentNumbers: [6, 8],
    harbors: { generic: 5, lumber: 1, brick: 1, wheat: 1, copper: 1, sheep: 2 },
  },
  terrainResource: {
    forest: 'lumber',
    clay: 'brick',
    pasture: 'sheep',
    field: 'wheat',
    mountain: 'copper',
  },
  wolfStartTerrain: 'steppe',
  dice: { count: 2, sides: 6, wolfRoll: 7 },
  bankTradeRatio: 4,
  harborRatio: { generic: 3, special: 2 },
  bankPerResource: 24,
  handLimit: 7,
  costs: {
    path: { lumber: 1, brick: 1 },
    house: { lumber: 1, brick: 1, sheep: 1, wheat: 1 },
    mansion: { copper: 3, wheat: 2 },
    dairy: { sheep: 2, wheat: 1 },
    devCard: { copper: 1, sheep: 1, wheat: 1 },
  },
  winterCosts: {
    house: { lumber: 1, brick: 1, wheat: 1 },
    mansion: { copper: 3, wheat: 1 },
    dairy: { sheep: 1, wheat: 1 },
  },
  points: { house: 1, mansion: 2, dairy: 1, vpCard: 1, longestPath: 2, strongestFold: 2 },
  production: { house: 1, mansion: 2, dairy: 1 },
  pieceLimits: { path: 15, house: 5, mansion: 4, dairy: 4 },
  devCards: {
    shepherdDog: 14,
    pickaxe: 2,
    abundance: 2,
    marketDay: 2,
    vpOven: 1,
    vpMill: 1,
    vpCoffeehouse: 1,
    vpSchool: 1,
    vpBathhouse: 1,
  },
  pickaxePaths: 2,
  abundancePicks: 2,
  maxDevCardsPerTurn: 1,
  longestPathMin: 5,
  strongestFoldMin: 3,
  dairy: { requiredAdjacentTerrain: 'pasture', cheesePicks: 1, tradeGiveSheep: 2, tradeGet: 1 },
  setup: { rounds: 2, resourceRound: 2 },
  seasons: {
    order: ['spring', 'summer', 'autumn', 'winter'],
    roundsPerSeason: 2,
    rotateStart: true,
    multipliers: {
      spring: { pasture: 2 },
      summer: { mountain: 2 },
      autumn: { field: 2 },
      winter: { pasture: 0, field: 0, mountain: 0 },
    },
    costSeason: 'winter',
  },
  events: {
    counts: {
      fertileRain: 1,
      fair: 1,
      travelingCraftsman: 1,
      springFestival: 1,
      caravan: 1,
      hail: 1,
      drought: 1,
      harshWinter: 1,
      wolfPack: 1,
      wedding: 1,
      headman: 1,
      imece: 2,
    },
    allowedSeasons: {
      fertileRain: ['spring', 'summer', 'autumn'],
      fair: ['spring', 'summer', 'autumn', 'winter'],
      travelingCraftsman: ['spring', 'summer', 'autumn', 'winter'],
      springFestival: ['spring'],
      caravan: ['spring', 'summer', 'autumn', 'winter'],
      hail: ['spring', 'summer'],
      drought: ['summer'],
      harshWinter: ['winter'],
      wolfPack: ['spring', 'summer', 'autumn', 'winter'],
      wedding: ['spring', 'summer', 'autumn', 'winter'],
      headman: ['spring', 'summer', 'autumn', 'winter'],
      imece: ['spring', 'summer', 'autumn', 'winter'],
    },
    fertileRain: { terrain: 'field', bonus: 1 },
    fairRatio: 3,
    headman: { ratio: 2, picksPerTurn: 1 },
    springFestivalPicks: 1,
    craftsmanPaths: 1,
    caravan: { give: { wheat: 2 }, get: { copper: 1 } },
    hail: { terrain: 'field', hexes: 1 },
    drought: { terrain: 'pasture' },
    harshWinter: { pay: 'wheat', amount: 1 },
    wolfPackWolves: 2,
    wedding: { givers: 2, cardsPerGiver: 1 },
    imece: { minContribution: 2, maxFountains: 2, fountainBonus: 1 },
  },
  maxTradeOffersPerTurn: 3,
  turnTimeSeconds: 90,
};

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends (infer U)[] ? U[] : T[K] extends object ? DeepPartial<T[K]> : T[K];
};

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function deepMerge<T>(base: T, override: unknown): T {
  if (!isPlainObject(override)) return (override === undefined ? base : override) as T;
  if (!isPlainObject(base)) return override as T;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(override)) {
    if (v === undefined) continue;
    out[k] = isPlainObject(v) && isPlainObject(out[k]) ? deepMerge(out[k], v) : v;
  }
  return out as T;
}

/** Returns a full config: defaults deep-merged with the given overrides (arrays are replaced). */
export function resolveConfig(override?: DeepPartial<GameConfig>): GameConfig {
  const merged = deepMerge(DEFAULT_CONFIG, override ?? {});
  return JSON.parse(JSON.stringify(merged)) as GameConfig;
}
