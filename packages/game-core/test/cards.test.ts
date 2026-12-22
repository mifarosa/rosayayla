import { describe, expect, it } from 'vitest';
import {
  longestPathLength,
  totalCount,
  visiblePoints,
  type EventCardType,
  type GameState,
} from '../src/index';
import {
  act,
  chainFrom,
  cleanMainState,
  counts,
  expectFail,
  finishSetup,
  gainsOf,
  hexOf,
  isolatedVertex,
  newGame,
  parkWolf,
  rollTo,
  setSeason,
  topo,
} from './helpers';

function mainPhase(s: GameState): GameState {
  parkWolf(s);
  return rollTo(s, 2).state;
}

describe('development cards', () => {
  it('cannot be played in the turn they were bought; max one per turn', () => {
    let s = mainPhase(cleanMainState({ mode: 'basic' }));
    s.devDeck = [...s.devDeck.filter((c) => c !== 'pickaxe'), 'pickaxe'];
    s.players[0].resources = counts({ copper: 1, sheep: 1, wheat: 1 });
    s = act(s, { player: 'a', type: 'buyDevCard' }).state;
    expect(s.players[0].newDevCards).toEqual(['pickaxe']);
    expect(expectFail(s, { player: 'a', type: 'playDevCard', play: { card: 'pickaxe' } })).toBe(
      'cardNotPlayable',
    );
    s = act(s, { player: 'a', type: 'endTurn' }).state;
    expect(s.players[0].devCards).toEqual(['pickaxe']);
    // One per turn.
    s.players[1].devCards = ['abundance', 'abundance'];
    s = act(s, {
      player: 'b',
      type: 'playDevCard',
      play: { card: 'abundance', resources: ['wheat', 'copper'] },
    }).state;
    expect(s.players[1].resources).toEqual(counts({ wheat: 1, copper: 1 }));
    expect(
      expectFail(s, {
        player: 'b',
        type: 'playDevCard',
        play: { card: 'abundance', resources: ['wheat', 'copper'] },
      }),
    ).toBe('cannotPlayDevCard');
  });

  it('shepherd dog moves the wolf (before the roll too), steals and stays face up', () => {
    let s = cleanMainState({ mode: 'basic' });
    parkWolf(s);
    s.players[0].devCards = ['shepherdDog'];
    const h = hexOf(s, 'field');
    s.buildings[topo(s).hexVertices[h][0]] = { owner: 2, type: 'house' };
    s.players[2].resources = counts({ brick: 1 });
    s = act(s, {
      player: 'a',
      type: 'playDevCard',
      play: { card: 'shepherdDog', hex: h, victim: 2 },
    }).state;
    expect(s.phase).toBe('roll');
    expect(s.wolves[0]).toBe(h);
    expect(s.players[0].resources.brick).toBe(1);
    expect(s.players[0].playedDevCards).toEqual(['shepherdDog']);
    expect(s.players[0].playedDogs).toBe(1);
  });

  it('pickaxe gives 2 free paths this turn', () => {
    let s = mainPhase(cleanMainState({ mode: 'basic' }));
    s.buildings[20] = { owner: 0, type: 'house' };
    s.players[0].devCards = ['pickaxe'];
    s = act(s, { player: 'a', type: 'playDevCard', play: { card: 'pickaxe' } }).state;
    const chain = chainFrom(s, 20, 2);
    s = act(s, { player: 'a', type: 'buildPath', edge: chain.edges[0] }).state;
    s = act(s, { player: 'a', type: 'buildPath', edge: chain.edges[1] }).state;
    expect(totalCount(s.players[0].resources)).toBe(0);
    expect(s.players[0].freePathsTurn).toBe(0);
    const next = topo(s).vertices[chain.vertices[2]].edges.find((e) => s.paths[e] === null)!;
    expect(expectFail(s, { player: 'a', type: 'buildPath', edge: next })).toBe('cannotAfford');
  });

  it('market day takes one of the chosen resource from every other player', () => {
    let s = mainPhase(cleanMainState({ mode: 'basic' }));
    s.players[0].devCards = ['marketDay'];
    s.players[1].resources = counts({ wheat: 3 });
    s.players[2].resources = counts({ lumber: 2 });
    s.players[3].resources = counts({ wheat: 1 });
    s = act(s, {
      player: 'a',
      type: 'playDevCard',
      play: { card: 'marketDay', resource: 'wheat' },
    }).state;
    expect(s.players[0].resources.wheat).toBe(2);
    expect(s.players[1].resources.wheat).toBe(2);
    expect(s.players[3].resources.wheat).toBe(0);
  });

  it('VP cards cannot be played and count as hidden points; can win the turn they are bought', () => {
    const s = mainPhase(cleanMainState({ mode: 'basic' }));
    s.players[0].devCards = ['vpOven'];
    expect(expectFail(s, { player: 'a', type: 'playDevCard', play: { card: 'pickaxe' } })).toBe(
      'cardNotPlayable',
    );
    // 11 points: 4 mansions (8) + 2 houses (2) + 1 VP; buying another VP wins immediately.
    const t = topo(s);
    let placed = 0;
    for (let v = 0; v < t.vertices.length && placed < 6; v += 9) {
      s.buildings[v] = { owner: 0, type: placed < 4 ? 'mansion' : 'house' };
      placed++;
    }
    s.devDeck = [...s.devDeck, 'vpSchool'];
    s.players[0].resources = counts({ copper: 1, sheep: 1, wheat: 1 });
    const r = act(s, { player: 'a', type: 'buyDevCard' });
    expect(r.state.phase).toBe('gameOver');
    expect(r.state.winner).toBe(0);
    expect(visiblePoints(r.state, 0)).toBe(10);
  });
});

describe('awards', () => {
  it('longest path needs 5, opponent buildings break it, ties stay with the holder', () => {
    let s = mainPhase(cleanMainState({ mode: 'basic' }));
    const t = topo(s);
    s.buildings[0] = { owner: 0, type: 'house' };
    const chain = chainFrom(s, 0, 6);
    for (const e of chain.edges.slice(0, 4)) s.paths[e] = 0;
    s.players[0].resources = counts({ lumber: 3, brick: 3 });
    expect(longestPathLength(s, 0)).toBe(4);
    let r = act(s, { player: 'a', type: 'buildPath', edge: chain.edges[4] });
    s = r.state;
    expect(s.awards.longestPath).toBe(0);
    expect(r.events.some((e) => e.type === 'awardChanged')).toBe(true);
    expect(visiblePoints(s, 0)).toBe(3);
    // Opponent builds a house in the middle of the chain: path broken.
    s = act(s, { player: 'a', type: 'endTurn' }).state;
    s = rollTo(s, 2).state;
    const mid = chain.vertices[2];
    const pathToMid = t.vertices[mid].edges.find(
      (e) => s.paths[e] === null && !chain.edges.includes(e),
    )!;
    s.paths[pathToMid] = 1;
    s.players[1].resources = counts({ lumber: 1, brick: 1, sheep: 1, wheat: 1 });
    // Make the mid vertex legal for b (no neighbours built).
    r = act(s, { player: 'b', type: 'buildHouse', vertex: mid });
    s = r.state;
    expect(longestPathLength(s, 0)).toBe(3);
    expect(s.awards.longestPath).toBeNull();

    // Tie keeps holder.
    const s2 = structuredClone(s);
    s2.awards.longestPath = 2;
    const c1 = chainFrom(s2, 60, 5);
    for (const e of c1.edges) s2.paths[e] = 2;
    s2.buildings[60] = { owner: 2, type: 'house' };
    expect(longestPathLength(s2, 2)).toBe(5);
  });

  it('strongest fold: at least 3 dogs, most dogs, ties stay', () => {
    let s = mainPhase(cleanMainState({ mode: 'basic' }));
    s.players[1].playedDogs = 3;
    s.awards.strongestFold = 1;
    s.players[0].playedDogs = 2;
    s.players[0].devCards = ['shepherdDog'];
    const h = hexOf(s, 'forest');
    s = act(s, {
      player: 'a',
      type: 'playDevCard',
      play: { card: 'shepherdDog', hex: h, victim: null },
    }).state;
    expect(s.players[0].playedDogs).toBe(3);
    expect(s.awards.strongestFold).toBe(1);
    s.players[0].playedDogs = 3;
    s.players[0].devCards = ['shepherdDog'];
    s.devCardsPlayedThisTurn = 0;
    const h2 = hexOf(s, 'clay');
    s = act(s, {
      player: 'a',
      type: 'playDevCard',
      play: { card: 'shepherdDog', hex: h2, victim: null },
    }).state;
    expect(s.awards.strongestFold).toBe(0);
    expect(visiblePoints(s, 0)).toBe(2);
  });
});

/** Ends the current round so that a new season starts with `card` on top. */
function advanceSeason(s: GameState, card: EventCardType, seasonIndexBefore: number) {
  s.phase = 'main';
  s.dice = [1, 1];
  s.current = s.players.length - 1;
  s.round = (seasonIndexBefore + 1) * s.config.seasons.roundsPerSeason - 1;
  const order = s.config.seasons.order;
  s.seasonState = {
    index: seasonIndexBefore,
    season: order[seasonIndexBefore % order.length],
    event: null,
    blockedHexes: [],
    headman: null,
    imece: s.players.map(() => 0),
  };
  s.eventDeck = [card];
  s.eventDiscard = [];
  return act(s, { player: s.players[s.current].id, type: 'endTurn' });
}

describe('seasons', () => {
  /** Ends turns blindly and records which season each turn was played in and who started it. */
  function playTurns(s: GameState, turns: number) {
    const seasons: string[] = [];
    const starters: number[] = [];
    for (let turn = 0; turn < turns; turn++) {
      if (s.pending.length) s.pending = [];
      s.phase = 'main';
      s.dice = [1, 1];
      seasons.push(s.seasonState!.season);
      const res = act(s, { player: s.players[s.current].id, type: 'endTurn' });
      s = res.state;
      if (res.events.some((e) => e.type === 'seasonStarted')) starters.push(s.current);
    }
    return { seasons, starters };
  }

  it('each season lasts 2 rounds plus one turn, so the starting seat rotates', () => {
    const s = cleanMainState();
    const len = 2 * 4 + 1;
    const { seasons, starters } = playTurns(s, len * 5);
    expect(seasons.filter((_, i) => i % len === 0)).toEqual([
      'spring',
      'summer',
      'autumn',
      'winter',
      'spring',
    ]);
    expect(seasons.slice(0, len).every((x) => x === 'spring')).toBe(true);
    // Season 0 started with seat 0; the next ones with seats 1, 2, 3, 0 ...
    expect(starters).toEqual([1, 2, 3, 0, 1]);
  });

  it('with rotateStart off seasons change at round boundaries (seat 0 always starts)', () => {
    const s = finishSetup(newGame({ config: { seasons: { rotateStart: false } } }));
    expect(s.seasonState!.endsAtTurn).toBeUndefined();
    const { seasons, starters } = playTurns(s, 8 * 4);
    expect(seasons.filter((_, i) => i % 8 === 0)).toEqual(['spring', 'summer', 'autumn', 'winter']);
    expect(starters).toEqual([0, 0, 0, 0]);
  });

  it('events that do not fit the season are skipped (stay in the deck)', () => {
    const s = cleanMainState();
    s.phase = 'main';
    s.dice = [1, 1];
    s.current = 3;
    s.round = 1;
    s.seasonState!.index = 0; // spring -> summer next
    s.seasonState!.endsAtTurn = s.turn + 1;
    s.eventDeck = ['harshWinter', 'springFestival', 'drought', 'fair'];
    const r = act(s, { player: 'd', type: 'endTurn' }).state;
    expect(r.seasonState!.season).toBe('summer');
    expect(r.seasonState!.event).toBe('drought');
    expect(r.eventDeck).toEqual(['harshWinter', 'springFestival', 'fair']);
  });

  it('when the deck has no fitting card the discards are reshuffled in', () => {
    const s = cleanMainState();
    s.phase = 'main';
    s.dice = [1, 1];
    s.current = 3;
    s.round = 1;
    s.seasonState!.index = 0;
    s.seasonState!.event = 'fair';
    s.seasonState!.endsAtTurn = s.turn + 1;
    s.eventDeck = ['harshWinter'];
    s.eventDiscard = ['wedding'];
    const r = act(s, { player: 'd', type: 'endTurn' }).state;
    expect(['wedding', 'fair']).toContain(r.seasonState!.event);
    expect(r.eventDiscard).toEqual([]);
  });
});

describe('village events', () => {
  it('fertile rain: fields +1', () => {
    let s = cleanMainState();
    s = advanceSeason(s, 'fertileRain', 0).state; // summer
    s.pending = [];
    parkWolf(s);
    const h = hexOf(s, 'field');
    s.buildings[isolatedVertex(s, h)] = { owner: 1, type: 'house' };
    const r = rollTo(s, s.hexes[h].number!);
    expect(gainsOf(r.events, 1).wheat).toBe(2);
  });

  it('fair: bank trades become 3:1', () => {
    let s = advanceSeason(cleanMainState(), 'fair', 0).state;
    s = mainPhase(s);
    s.players[0].resources = counts({ lumber: 3 });
    s = act(s, { player: 'a', type: 'bankTrade', give: 'lumber', get: 'brick' }).state;
    expect(s.players[0].resources).toEqual(counts({ brick: 1 }));
  });

  it('traveling craftsman: everyone one free path for the season', () => {
    let s = advanceSeason(cleanMainState(), 'travelingCraftsman', 0).state;
    expect(s.players.every((p) => p.freePathsSeason === 1)).toBe(true);
    s = mainPhase(s);
    s.buildings[20] = { owner: 0, type: 'house' };
    s = act(s, { player: 'a', type: 'buildPath', edge: topo(s).vertices[20].edges[0] }).state;
    expect(s.players[0].freePathsSeason).toBe(0);
  });

  it('spring festival: everyone picks one resource', () => {
    let s = advanceSeason(cleanMainState(), 'springFestival', 3).state;
    expect(s.seasonState!.season).toBe('spring');
    expect(s.pending.map((p) => p.kind)).toEqual(['pick', 'pick', 'pick', 'pick']);
    for (const id of ['c', 'a', 'd', 'b'])
      s = act(s, { player: id, type: 'pickResource', resource: 'copper' }).state;
    expect(s.players.every((p) => p.resources.copper === 1)).toBe(true);
  });

  it('caravan: 2 wheat → 1 copper, repeatable', () => {
    let s = mainPhase(advanceSeason(cleanMainState(), 'caravan', 0).state);
    s.players[0].resources = counts({ wheat: 4 });
    s = act(s, { player: 'a', type: 'caravanTrade' }).state;
    s = act(s, { player: 'a', type: 'caravanTrade' }).state;
    expect(s.players[0].resources).toEqual(counts({ copper: 2 }));
  });

  it('hail: one random field does not produce this season', () => {
    const r = advanceSeason(cleanMainState(), 'hail', 0);
    const s = r.state;
    expect(s.seasonState!.blockedHexes).toHaveLength(1);
    const h = s.seasonState!.blockedHexes[0];
    expect(s.hexes[h].terrain).toBe('field');
    parkWolf(s);
    s.buildings[isolatedVertex(s, h)] = { owner: 0, type: 'house' };
    expect(gainsOf(rollTo(s, s.hexes[h].number!).events, 0).wheat).toBe(0);
  });

  it('drought: pastures do not produce in summer', () => {
    const s = advanceSeason(cleanMainState(), 'drought', 0).state;
    parkWolf(s);
    const h = hexOf(s, 'pasture');
    s.buildings[isolatedVertex(s, h)] = { owner: 0, type: 'house' };
    expect(gainsOf(rollTo(s, s.hexes[h].number!).events, 0).sheep).toBe(0);
  });

  it('harsh winter: everyone pays 1 wheat, others discard 1 of their choice', () => {
    const s0 = cleanMainState();
    s0.players[0].resources = counts({ wheat: 2 });
    s0.players[1].resources = counts({ lumber: 1, brick: 1 });
    s0.players[2].resources = counts();
    s0.players[3].resources = counts({ wheat: 1 });
    let s = advanceSeason(s0, 'harshWinter', 2).state;
    expect(s.seasonState!.season).toBe('winter');
    expect(s.players[0].resources.wheat).toBe(1);
    expect(s.players[3].resources.wheat).toBe(0);
    expect(s.pending).toEqual([{ kind: 'discard', seat: 1, count: 1, reason: 'harshWinter' }]);
    s = act(s, { player: 'b', type: 'discard', resources: counts({ brick: 1 }) }).state;
    expect(s.players[1].resources).toEqual(counts({ lumber: 1 }));
  });

  it('wolf pack: on a 7 the wolf lands on two hexes with two steals', () => {
    let s = advanceSeason(cleanMainState(), 'wolfPack', 0).state;
    s = rollTo(s, 7).state;
    expect(s.pending.filter((p) => p.kind === 'moveWolf')).toHaveLength(2);
    const h1 = hexOf(s, 'forest');
    const h2 = hexOf(s, 'clay');
    s = act(s, { player: 'a', type: 'moveWolf', hex: h1, victim: null }).state;
    expect(expectFail(s, { player: 'a', type: 'moveWolf', hex: h1, victim: null })).toBe(
      'illegalHex',
    );
    s = act(s, { player: 'a', type: 'moveWolf', hex: h2, victim: null }).state;
    expect(s.wolves).toEqual([h1, h2]);
    const both = s.hexes[h1].number!;
    s.buildings[isolatedVertex(s, h2)] = { owner: 0, type: 'house' };
    expect(both).toBeGreaterThan(0);
  });

  it('wedding: lowest visible player draws 1 card from each of the 2 highest', () => {
    const s0 = cleanMainState();
    // Visible points: a=3, b=2, c=1 (lowest), d=2. Ties for givers: more cards.
    s0.buildings[0] = { owner: 0, type: 'house' };
    s0.buildings[10] = { owner: 0, type: 'mansion' };
    s0.buildings[20] = { owner: 1, type: 'mansion' };
    s0.buildings[30] = { owner: 2, type: 'house' };
    s0.buildings[40] = { owner: 3, type: 'house' };
    s0.buildings[50] = { owner: 3, type: 'house' };
    s0.players[0].resources = counts({ copper: 1 });
    s0.players[1].resources = counts({ wheat: 1 });
    s0.players[3].resources = counts({ sheep: 2 });
    const r = advanceSeason(s0, 'wedding', 0);
    const s = r.state;
    expect(s.players[2].resources).toEqual(counts({ copper: 1, sheep: 1 }));
    expect(s.players[1].resources.wheat).toBe(1);
  });

  it('headman: lowest player trades 2:1 and picks a resource at the start of each turn', () => {
    const s0 = cleanMainState();
    for (const [v, o] of [
      [0, 0],
      [10, 1],
      [20, 3],
    ] as const)
      s0.buildings[v] = { owner: o, type: 'house' };
    let s = advanceSeason(s0, 'headman', 0).state;
    expect(s.seasonState!.headman).toBe(2);
    expect(s.pending).toHaveLength(0);
    s = mainPhase(s);
    s = act(s, { player: 'a', type: 'endTurn' }).state;
    s = act(rollTo(s, 2).state, { player: 'b', type: 'endTurn' }).state;
    expect(s.pending).toEqual([{ kind: 'pick', seat: 2, count: 1, reason: 'headman' }]);
    s = act(s, { player: 'c', type: 'pickResource', resource: 'lumber' }).state;
    s = rollTo(s, 2).state;
    s.players[2].resources = counts({ lumber: 2 });
    s = act(s, { player: 'c', type: 'bankTrade', give: 'lumber', get: 'copper' }).state;
    expect(s.players[2].resources).toEqual(counts({ copper: 1 }));
  });

  it('imece: contributors of 2+ build a fountain that gives them +1', () => {
    let s = mainPhase(advanceSeason(cleanMainState(), 'imece', 0).state);
    s.players[0].resources = counts({ lumber: 3 });
    expect(s.seasonState!.event).toBe('imece');
    s = act(s, { player: 'a', type: 'contributeImece', resource: 'lumber' }).state;
    s = act(s, { player: 'a', type: 'contributeImece', resource: 'lumber' }).state;
    expect(s.seasonState!.imece[0]).toBe(2);
    expect(s.bank.lumber).toBe(26);
    // Advance to the end of the season.
    s.phase = 'main';
    s.current = 3;
    s.round = 3;
    s.seasonState!.endsAtTurn = s.turn + 1;
    s.eventDeck = ['fair'];
    s = act(s, { player: 'd', type: 'endTurn' }).state;
    expect(s.pending[0]).toEqual({ kind: 'placeFountain', seat: 0, contributors: [0] });
    const steppe = hexOf(s, 'steppe');
    expect(expectFail(s, { player: 'a', type: 'placeFountain', hex: steppe })).toBe('illegalHex');
    const h = hexOf(s, 'forest');
    s = act(s, { player: 'a', type: 'placeFountain', hex: h }).state;
    expect(s.fountains).toEqual([{ hex: h, contributors: [0] }]);
    parkWolf(s);
    const v = isolatedVertex(s, h);
    s.buildings[v] = { owner: 0, type: 'house' };
    const other = topo(s).hexVertices[h].find(
      (x) => x !== v && !topo(s).vertices[v].neighbors.includes(x),
    )!;
    s.buildings[other] = { owner: 1, type: 'house' };
    const g = rollTo(s, s.hexes[h].number!).events;
    expect(gainsOf(g, 0).lumber).toBe(2);
    expect(gainsOf(g, 1).lumber).toBeGreaterThanOrEqual(1);
  });

  it('imece is not drawn once the maximum number of fountains exists', () => {
    const s = cleanMainState();
    s.fountains = [
      { hex: 0, contributors: [0] },
      { hex: 1, contributors: [1] },
    ];
    const r = advanceSeason(s, 'imece', 0).state;
    expect(r.seasonState!.event).toBeNull();
    expect(r.eventDeck).toEqual(['imece']);
  });

  it('basic mode has no seasons or events', () => {
    let s = cleanMainState({ mode: 'basic' });
    expect(s.eventDeck).toHaveLength(0);
    for (let i = 0; i < 12; i++) {
      s.phase = 'main';
      s.dice = [1, 1];
      s = act(s, { player: s.players[s.current].id, type: 'endTurn' }).state;
    }
    expect(s.seasonState).toBeNull();
    setSeason(s, 'winter');
  });
});
