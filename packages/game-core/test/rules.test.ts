import { describe, expect, it } from 'vitest';
import { getLegalActions, isVertexOpen, costOf, totalCount, type GameState } from '../src/index';
import {
  act,
  cleanMainState,
  counts,
  expectFail,
  gainsOf,
  hexOf,
  isolatedVertex,
  newGame,
  parkWolf,
  rollTo,
  setSeason,
  topo,
} from './helpers';

describe('setup', () => {
  it('uses snake order 1-2-3-4-4-3-2-1', () => {
    const s = newGame();
    expect(s.setup!.order).toEqual([0, 1, 2, 3, 3, 2, 1, 0]);
  });

  it('enforces the distance rule and connected first path', () => {
    let s = newGame();
    const t = topo(s);
    const v = 10;
    s = act(s, { player: 'a', type: 'buildHouse', vertex: v }).state;
    // Path must touch the new house.
    const farEdge = t.edges.findIndex((e) => !e.vertices.includes(v));
    expect(expectFail(s, { player: 'a', type: 'buildPath', edge: farEdge })).toBe('illegalEdge');
    s = act(s, { player: 'a', type: 'buildPath', edge: t.vertices[v].edges[0] }).state;
    // Next player cannot build next to the house.
    const neighbor = t.vertices[v].neighbors[0];
    expect(expectFail(s, { player: 'b', type: 'buildHouse', vertex: neighbor })).toBe(
      'illegalVertex',
    );
    expect(expectFail(s, { player: 'b', type: 'buildHouse', vertex: v })).toBe('illegalVertex');
    expect(isVertexOpen(s, neighbor)).toBe(false);
    // Out of turn.
    expect(expectFail(s, { player: 'c', type: 'buildHouse', vertex: 40 })).toBe('notYourTurn');
  });

  it('gives starting resources only for the second house', () => {
    let s = newGame();
    const t = topo(s);
    let firstGain = -1;
    while (s.phase === 'setup') {
      const id = s.players[s.current].id;
      const legal = getLegalActions(s, id);
      const r = act(s, legal[0]);
      const ev = r.events.find((e) => e.type === 'setupResources');
      if (ev && ev.type === 'setupResources') {
        const house =
          r.state.setup?.lastHouse ?? (legal[0].type === 'buildHouse' ? legal[0].vertex : -1);
        const producing = t.vertices[house].hexes.filter(
          (h) => s.hexes[h].terrain !== 'steppe',
        ).length;
        expect(totalCount(ev.resources)).toBe(producing);
        if (firstGain < 0) firstGain = r.state.step;
      }
      s = r.state;
    }
    // The first 4 houses (placements 1..4) do not give resources.
    expect(firstGain).toBeGreaterThan(8);
    expect(s.phase).toBe('roll');
    expect(s.current).toBe(0);
    expect(s.seasonState?.season).toBe('spring');
  });
});

function withBuilding(s: GameState, v: number, type: 'house' | 'mansion' | 'dairy', owner = 0) {
  s.buildings[v] = { owner, type };
}

describe('production', () => {
  it('house 1x, mansion 2x, dairy 1x', () => {
    for (const [type, amount] of [
      ['house', 1],
      ['mansion', 2],
      ['dairy', 1],
    ] as const) {
      const s = cleanMainState({ mode: 'basic' });
      const h = hexOf(s, 'forest');
      parkWolf(s);
      withBuilding(s, isolatedVertex(s, h), type);
      const { events } = rollTo(s, s.hexes[h].number!);
      expect(gainsOf(events, 0).lumber).toBe(amount);
    }
  });

  it('the wolf blocks production', () => {
    const s = cleanMainState({ mode: 'basic' });
    const h = hexOf(s, 'clay');
    withBuilding(s, isolatedVertex(s, h), 'house');
    s.wolves = [h];
    const { events } = rollTo(s, s.hexes[h].number!);
    expect(gainsOf(events, 0).brick).toBe(0);
  });

  it('basic mode produces normally all the time', () => {
    const s = cleanMainState({ mode: 'basic' });
    expect(s.seasonState).toBeNull();
    const h = hexOf(s, 'pasture');
    parkWolf(s);
    withBuilding(s, isolatedVertex(s, h), 'house');
    const { events } = rollTo(s, s.hexes[h].number!);
    expect(gainsOf(events, 0).sheep).toBe(1);
  });

  it('seasonal multipliers: spring pasture, summer mountain, autumn field, winter none', () => {
    const cases = [
      ['spring', 'pasture', 'sheep', 2],
      ['summer', 'mountain', 'copper', 2],
      ['autumn', 'field', 'wheat', 2],
      ['spring', 'forest', 'lumber', 1],
      ['winter', 'pasture', 'sheep', 0],
      ['winter', 'field', 'wheat', 0],
      ['winter', 'mountain', 'copper', 0],
      ['winter', 'forest', 'lumber', 1],
      ['winter', 'clay', 'brick', 1],
    ] as const;
    for (const [season, terrain, res, amount] of cases) {
      const s = cleanMainState();
      setSeason(s, season);
      parkWolf(s);
      const h = hexOf(s, terrain);
      withBuilding(s, isolatedVertex(s, h), 'mansion');
      const { events } = rollTo(s, s.hexes[h].number!);
      expect(gainsOf(events, 0)[res], `${season} ${terrain}`).toBe(amount * 2);
    }
  });

  it('nobody gets a resource the bank cannot pay to everyone', () => {
    const s = cleanMainState({ mode: 'basic' });
    parkWolf(s);
    const h = hexOf(s, 'forest');
    const t = topo(s);
    withBuilding(s, t.hexVertices[h][0], 'house', 0);
    withBuilding(s, t.hexVertices[h][3], 'house', 1);
    s.bank.lumber = 1;
    const { events } = rollTo(s, s.hexes[h].number!);
    expect(gainsOf(events, 0).lumber + gainsOf(events, 1).lumber).toBe(0);
  });
});

describe('winter costs', () => {
  it('house, mansion and dairy are cheaper in winter; path and dev card are not', () => {
    const s = cleanMainState();
    setSeason(s, 'winter');
    expect(costOf(s, 'house')).toEqual(counts({ lumber: 1, brick: 1, wheat: 1 }));
    expect(costOf(s, 'mansion')).toEqual(counts({ copper: 3, wheat: 1 }));
    expect(costOf(s, 'dairy')).toEqual(counts({ sheep: 1, wheat: 1 }));
    expect(costOf(s, 'path')).toEqual(counts({ lumber: 1, brick: 1 }));
    expect(costOf(s, 'devCard')).toEqual(counts({ copper: 1, sheep: 1, wheat: 1 }));
    setSeason(s, 'summer');
    expect(costOf(s, 'house')).toEqual(counts({ lumber: 1, brick: 1, sheep: 1, wheat: 1 }));
    expect(costOf(s, 'mansion')).toEqual(counts({ copper: 3, wheat: 2 }));
    expect(costOf(s, 'dairy')).toEqual(counts({ sheep: 2, wheat: 1 }));
  });

  it('basic mode never uses winter costs', () => {
    const s = cleanMainState({ mode: 'basic' });
    expect(costOf(s, 'house').sheep).toBe(1);
  });

  it('a house can be built without sheep in winter', () => {
    let s = cleanMainState();
    setSeason(s, 'winter');
    parkWolf(s);
    const t = topo(s);
    const v = 30;
    withBuilding(s, v, 'house');
    const e1 = t.vertices[v].edges[0];
    const [a, b] = t.edges[e1].vertices;
    const mid = a === v ? b : a;
    const e2 = t.vertices[mid].edges.find((e) => e !== e1)!;
    const [c, d] = t.edges[e2].vertices;
    const far = c === mid ? d : c;
    s.paths[e1] = 0;
    s.paths[e2] = 0;
    s = rollTo(s, 2).state;
    s.players[0].resources = counts({ lumber: 1, brick: 1, wheat: 1 });
    const r = act(s, { player: 'a', type: 'buildHouse', vertex: far });
    expect(r.state.buildings[far]).toEqual({ owner: 0, type: 'house' });
    expect(totalCount(r.state.players[0].resources)).toBe(0);
  });
});

describe('wolf and the 7-card limit', () => {
  it('players with more than 7 cards discard half (rounded down); then the wolf moves and steals', () => {
    let s = cleanMainState({ mode: 'basic' });
    s.players[0].resources = counts({ lumber: 9 });
    s.players[1].resources = counts({ brick: 8, sheep: 3 });
    s.players[2].resources = counts({ wheat: 7 });
    s.players[3].resources = counts({ copper: 2 });
    const r = rollTo(s, 7);
    s = r.state;
    expect(gainsOf(r.events, 0).lumber).toBe(0);
    const pend = s.pending.map((p) => [p.kind, p.seat, 'count' in p ? p.count : 0]);
    expect(pend).toEqual([
      ['discard', 0, 4],
      ['discard', 1, 5],
      ['moveWolf', 0, 0],
    ]);
    // Discards can happen in any order; the wolf waits.
    expect(expectFail(s, { player: 'a', type: 'moveWolf', hex: 5, victim: null })).toBe(
      'wrongDecision',
    );
    expect(expectFail(s, { player: 'b', type: 'discard', resources: counts({ brick: 4 }) })).toBe(
      'wrongDiscardCount',
    );
    s = act(s, { player: 'b', type: 'discard', resources: counts({ brick: 4, sheep: 1 }) }).state;
    s = act(s, { player: 'a', type: 'discard', resources: counts({ lumber: 4 }) }).state;
    expect(totalCount(s.players[1].resources)).toBe(6);
    // Wolf onto a hex with player d's house: must steal from d.
    const h = hexOf(s, 'mountain');
    const v = topo(s).hexVertices[h][0];
    s.buildings[v] = { owner: 3, type: 'house' };
    expect(expectFail(s, { player: 'a', type: 'moveWolf', hex: h, victim: null })).toBe(
      'illegalVictim',
    );
    expect(expectFail(s, { player: 'a', type: 'moveWolf', hex: s.wolves[0], victim: null })).toBe(
      'illegalHex',
    );
    const res = act(s, { player: 'a', type: 'moveWolf', hex: h, victim: 3 });
    s = res.state;
    expect(s.wolves[0]).toBe(h);
    expect(s.players[3].resources.copper).toBe(1);
    expect(s.players[0].resources.copper).toBe(1);
    expect(s.pending).toHaveLength(0);
    expect(s.phase).toBe('main');
  });

  it('the hex under the wolf stays blocked until it leaves', () => {
    const s = cleanMainState({ mode: 'basic' });
    const h = hexOf(s, 'field');
    s.wolves = [h];
    withBuilding(s, isolatedVertex(s, h), 'house');
    expect(gainsOf(rollTo(s, s.hexes[h].number!).events, 0).wheat).toBe(0);
  });
});

describe('dairy', () => {
  it('can only be built on a house next to a pasture', () => {
    let s = cleanMainState({ mode: 'basic' });
    parkWolf(s);
    const t = topo(s);
    const notPasture = t.vertices.findIndex((v) =>
      v.hexes.every((h) => s.hexes[h].terrain !== 'pasture'),
    );
    const pastureV = isolatedVertex(s, hexOf(s, 'pasture'));
    withBuilding(s, notPasture, 'house');
    withBuilding(s, pastureV, 'house');
    s = rollTo(s, 2).state;
    s.players[0].resources = counts({ sheep: 4, wheat: 2 });
    expect(expectFail(s, { player: 'a', type: 'upgradeDairy', vertex: notPasture })).toBe(
      'illegalVertex',
    );
    s = act(s, { player: 'a', type: 'upgradeDairy', vertex: pastureV }).state;
    expect(s.buildings[pastureV]!.type).toBe('dairy');
    // A dairy cannot become a mansion (choice is permanent).
    s.players[0].resources = counts({ copper: 3, wheat: 2 });
    expect(expectFail(s, { player: 'a', type: 'upgradeMansion', vertex: pastureV })).toBe(
      'illegalVertex',
    );
  });

  it('cheese: an adjacent producing pasture gives 2 free bank picks', () => {
    let s = cleanMainState({ mode: 'basic' });
    parkWolf(s);
    const h = hexOf(s, 'pasture');
    withBuilding(s, isolatedVertex(s, h), 'dairy');
    const r = rollTo(s, s.hexes[h].number!);
    s = r.state;
    expect(gainsOf(r.events, 0).sheep).toBe(1);
    expect(s.pending).toEqual([{ kind: 'pick', seat: 0, count: 2, reason: 'cheese' }]);
    expect(expectFail(s, { player: 'a', type: 'endTurn' })).toBe('pendingDecision');
    s = act(s, { player: 'a', type: 'pickResource', resource: 'copper' }).state;
    s = act(s, { player: 'a', type: 'pickResource', resource: 'wheat' }).state;
    expect(s.players[0].resources).toEqual(counts({ sheep: 1, copper: 1, wheat: 1 }));
    expect(s.pending).toHaveLength(0);
  });

  it('dairy trade: 2 sheep for any 1 resource, any time on own turn', () => {
    let s = cleanMainState({ mode: 'basic' });
    parkWolf(s);
    const v = isolatedVertex(s, hexOf(s, 'pasture'));
    s = rollTo(s, 2).state;
    s.players[0].resources = counts({ sheep: 4 });
    expect(expectFail(s, { player: 'a', type: 'dairyTrade', get: 'copper' })).toBe('noDairy');
    s.buildings[v] = { owner: 0, type: 'dairy' };
    s = act(s, { player: 'a', type: 'dairyTrade', get: 'copper' }).state;
    s = act(s, { player: 'a', type: 'dairyTrade', get: 'lumber' }).state;
    expect(s.players[0].resources).toEqual(counts({ copper: 1, lumber: 1 }));
  });
});

describe('piece limits and building rules', () => {
  it('cannot exceed piece limits', () => {
    let s = cleanMainState({
      mode: 'basic',
      config: { pieceLimits: { path: 1, house: 5, mansion: 4, dairy: 4 } },
    });
    parkWolf(s);
    const t = topo(s);
    withBuilding(s, 20, 'house');
    s = rollTo(s, 2).state;
    s.players[0].resources = counts({ lumber: 5, brick: 5 });
    const e = t.vertices[20].edges;
    s = act(s, { player: 'a', type: 'buildPath', edge: e[0] }).state;
    expect(expectFail(s, { player: 'a', type: 'buildPath', edge: e[1] })).toBe('noPiecesLeft');
  });

  it('houses need a connected path and paths cannot pass through opponents', () => {
    let s = cleanMainState({ mode: 'basic' });
    parkWolf(s);
    const t = topo(s);
    withBuilding(s, 20, 'house');
    s = rollTo(s, 2).state;
    s.players[0].resources = counts({ lumber: 5, brick: 5, sheep: 2, wheat: 2 });
    const far = t.vertices.findIndex(
      (v, i) => i > 40 && isVertexOpen(s, i) && !v.neighbors.includes(20),
    );
    expect(expectFail(s, { player: 'a', type: 'buildHouse', vertex: far })).toBe('illegalVertex');
    // Opponent house at the end of our path blocks extension through it.
    const e1 = t.vertices[20].edges[0];
    const [x, y] = t.edges[e1].vertices;
    const mid = x === 20 ? y : x;
    s = act(s, { player: 'a', type: 'buildPath', edge: e1 }).state;
    s.buildings[mid] = { owner: 1, type: 'house' };
    const beyond = t.vertices[mid].edges.find((e) => e !== e1)!;
    expect(expectFail(s, { player: 'a', type: 'buildPath', edge: beyond })).toBe('illegalEdge');
  });
});

describe('trading', () => {
  it('bank 4:1, generic harbor 3:1, special harbor 2:1', () => {
    let s = cleanMainState({ mode: 'basic' });
    parkWolf(s);
    s = rollTo(s, 2).state;
    s.players[0].resources = counts({ lumber: 4 });
    let r = act(s, { player: 'a', type: 'bankTrade', give: 'lumber', get: 'wheat' }).state;
    expect(r.players[0].resources).toEqual(counts({ wheat: 1 }));
    const t = topo(s);
    const generic = s.harbors.find((h) => h.type === 'generic')!;
    const lumberHarbor = s.harbors.find((h) => h.type === 'lumber')!;
    const s2 = structuredClone(s);
    s2.buildings[t.edges[generic.edge].vertices[0]] = { owner: 0, type: 'house' };
    s2.players[0].resources = counts({ lumber: 3 });
    r = act(s2, { player: 'a', type: 'bankTrade', give: 'lumber', get: 'wheat' }).state;
    expect(r.players[0].resources).toEqual(counts({ wheat: 1 }));
    const s3 = structuredClone(s);
    s3.buildings[t.edges[lumberHarbor.edge].vertices[1]] = { owner: 0, type: 'house' };
    s3.players[0].resources = counts({ lumber: 2, brick: 2 });
    r = act(s3, { player: 'a', type: 'bankTrade', give: 'lumber', get: 'wheat' }).state;
    expect(r.players[0].resources).toEqual(counts({ wheat: 1, brick: 2 }));
    expect(expectFail(r, { player: 'a', type: 'bankTrade', give: 'brick', get: 'wheat' })).toBe(
      'cannotAfford',
    );
  });

  it('player trade: offer, reject, accept, cancel', () => {
    let s = cleanMainState({ mode: 'basic' });
    parkWolf(s);
    s = rollTo(s, 2).state;
    s.players[0].resources = counts({ lumber: 2 });
    s.players[1].resources = counts({ wheat: 1 });
    s.players[2].resources = counts({ wheat: 2 });
    const offer = {
      player: 'a',
      type: 'offerTrade',
      give: counts({ lumber: 1 }),
      get: counts({ wheat: 1 }),
      to: [1, 2, 3] as number[],
    } as const;
    s = act(s, offer).state;
    expect(expectFail(s, { player: 'a', type: 'endTurn' })).toBe('tradeOfferOpen');
    expect(expectFail(s, { player: 'd', type: 'respondTrade', accept: true })).toBe('cannotAfford');
    s = act(s, { player: 'b', type: 'respondTrade', accept: false }).state;
    s = act(s, { player: 'c', type: 'respondTrade', accept: true }).state;
    expect(s.tradeOffer).toBeNull();
    expect(s.players[0].resources).toEqual(counts({ lumber: 1, wheat: 1 }));
    expect(s.players[2].resources).toEqual(counts({ lumber: 1, wheat: 1 }));
    // All reject closes the offer.
    s = act(s, { ...offer, to: [1] }).state;
    s = act(s, { player: 'b', type: 'respondTrade', accept: false }).state;
    expect(s.tradeOffer).toBeNull();
    // Cancel.
    s = act(s, { ...offer, to: [1] }).state;
    expect(expectFail(s, { player: 'b', type: 'cancelTrade' })).toBe('notOfferer');
    s = act(s, { player: 'a', type: 'cancelTrade' }).state;
    expect(s.tradeOffer).toBeNull();
    expect(expectFail(s, { ...offer, to: [1] })).toBe('tooManyOffers');
  });
});
