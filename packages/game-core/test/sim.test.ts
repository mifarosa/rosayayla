import { describe, expect, it } from 'vitest';
import {
  BOT_KINDS,
  botDecide,
  getLegalActions,
  getPlayerView,
  filterEventsForSeat,
  piecesUsed,
  RESOURCES,
  simulateGame,
  totalCount,
  totalPoints,
  visiblePoints,
  applyAction,
  type BotKind,
  type GameState,
} from '../src/index';
import { act, newGame, finishSetup } from './helpers';

describe('determinism', () => {
  it('same seed and same bots produce the identical game', () => {
    const a = simulateGame({
      seed: 'det-1',
      bots: ['greedy', 'normal', 'hard', 'dairyFocused'],
      mode: 'full',
    });
    const b = simulateGame({
      seed: 'det-1',
      bots: ['greedy', 'normal', 'hard', 'dairyFocused'],
      mode: 'full',
    });
    expect(a).toEqual(b);
  });

  it('replaying the same actions reproduces the same state', () => {
    const actions: Parameters<typeof applyAction>[1][] = [];
    const first: GameState[] = [];
    simulateGame({
      seed: 'replay',
      bots: ['normal', 'normal', 'normal'],
      mode: 'full',
      onStep: (s, a) => {
        actions.push(a);
        first.push(s);
      },
    });
    let s = createLike();
    actions.forEach((a, i) => {
      s = act(s, a).state;
      if (i % 50 === 0) expect(s).toEqual(first[i]);
    });
    expect(s).toEqual(first[first.length - 1]);

    function createLike(): GameState {
      return newGame({
        seed: 'replay',
        board: 'random',
        players: [0, 1, 2].map((i) => ({ id: `p${i}`, name: `normal-${i}` })),
      });
    }
  });

  it('applyAction does not mutate its input', () => {
    const s = finishSetup(newGame());
    const copy = structuredClone(s);
    applyAction(s, { player: 'a', type: 'rollDice' });
    expect(s).toEqual(copy);
  });

  it('rejects garbage input without throwing', () => {
    const s = newGame();
    expect(applyAction(s, null as never).ok).toBe(false);
    expect(applyAction(s, { player: 'zz', type: 'endTurn' }).ok).toBe(false);
    expect(applyAction(s, { player: 'a', type: 'nonsense' } as never).ok).toBe(false);
    expect(applyAction(s, { player: 'a', type: 'buildHouse', vertex: 9999 }).ok).toBe(false);
    expect(applyAction(s, { player: 'a', type: 'buildHouse', vertex: 'x' } as never).ok).toBe(
      false,
    );
  });
});

describe('getPlayerView', () => {
  it('hides other hands, dev cards, deck order, rng and seed', () => {
    let s = finishSetup(newGame());
    s = structuredClone(s);
    s.players[1].devCards = ['vpMill', 'shepherdDog'];
    s.players[1].resources.copper = 3;
    const view = getPlayerView(s, 'a');
    const json = JSON.stringify(view);
    expect(view.me).toBe(0);
    expect(view.players[0].resources).toEqual(s.players[0].resources);
    expect(view.players[1].resources).toBeNull();
    expect(view.players[1].resourceCount).toBe(totalCount(s.players[1].resources));
    expect(view.players[1].devCards).toBeNull();
    expect(view.players[1].devCardCount).toBe(2);
    expect(view.players[1].totalPoints).toBeNull();
    expect(JSON.stringify(view.players)).not.toContain('vpMill');
    expect('rng' in view).toBe(false);
    expect('seed' in view).toBe(false);
    expect('devDeck' in view).toBe(false);
    expect('eventDeck' in view).toBe(false);
    expect(view.devDeckCount).toBe(s.devDeck.length);
    expect(json).not.toContain('"seed"');
    // A spectator sees nobody's hand.
    const spec = getPlayerView(s, null);
    expect(spec.players.every((p) => p.resources === null)).toBe(true);
  });

  it('redacts stolen resources and bought cards for uninvolved players', () => {
    const events = [
      { type: 'stolen', thief: 0, victim: 1, resource: 'wheat', reason: 'wolf' } as const,
      { type: 'devCardBought', seat: 2, card: 'vpOven' } as const,
    ];
    expect(filterEventsForSeat(events, 3)).toEqual([
      { ...events[0], resource: null },
      { ...events[1], card: null },
    ]);
    expect(filterEventsForSeat(events, 0)[0]).toEqual(events[0]);
    expect(filterEventsForSeat(events, 2)[1]).toEqual(events[1]);
  });

  it('legal actions computed from the view match the full state', () => {
    let checked = 0;
    simulateGame({
      seed: 'legal-view',
      bots: ['normal', 'greedy', 'hard', 'easy'],
      mode: 'full',
      onStep: (s) => {
        if (s.step % 7 !== 0 || s.phase === 'gameOver') return;
        for (const p of s.players) {
          expect(getLegalActions(getPlayerView(s, p.id), p.id)).toEqual(getLegalActions(s, p.id));
          checked++;
        }
      },
    });
    expect(checked).toBeGreaterThan(50);
  });
});

function checkInvariants(s: GameState) {
  const cfg = s.config;
  for (const r of RESOURCES) {
    const total = s.bank[r] + s.players.reduce((sum, p) => sum + p.resources[r], 0);
    expect(total, `conservation of ${r}`).toBe(cfg.bankPerResource);
    expect(s.bank[r]).toBeGreaterThanOrEqual(0);
    for (const p of s.players) expect(p.resources[r]).toBeGreaterThanOrEqual(0);
  }
  const cards =
    s.devDeck.length +
    s.players.reduce(
      (sum, p) => sum + p.devCards.length + p.newDevCards.length + p.playedDevCards.length,
      0,
    );
  expect(cards).toBe(Object.values(cfg.devCards).reduce((a, b) => a + b, 0));
  s.players.forEach((p, seat) => {
    const used = piecesUsed(s, seat);
    expect(used.path).toBeLessThanOrEqual(cfg.pieceLimits.path);
    expect(used.house).toBeLessThanOrEqual(cfg.pieceLimits.house);
    expect(used.mansion).toBeLessThanOrEqual(cfg.pieceLimits.mansion);
    expect(used.dairy).toBeLessThanOrEqual(cfg.pieceLimits.dairy);
    const vis = visiblePoints(s, seat);
    const tot = totalPoints(s, seat)!;
    expect(tot).toBeGreaterThanOrEqual(vis);
    if (
      s.phase !== 'gameOver' &&
      s.phase !== 'setup' &&
      seat === s.current &&
      s.pending.length === 0
    ) {
      expect(tot).toBeLessThan(cfg.winPoints);
    }
    expect(p.playedDogs).toBe(p.playedDevCards.filter((c) => c === 'shepherdDog').length);
  });
  // Distance rule holds on the whole board.
  if (s.awards.longestPath !== null) expect(s.awards.longestPath).toBeLessThan(s.players.length);
  if (s.mode === 'full' && s.seasonState) {
    const events = s.eventDeck.length + s.eventDiscard.length + (s.seasonState.event ? 1 : 0);
    expect(events).toBe(Object.values(cfg.events.counts).reduce((a, b) => a + b, 0));
  }
  expect(s.wolves.length).toBeGreaterThanOrEqual(1);
}

describe('bot fuzz (200 games)', () => {
  it('keeps invariants: resource conservation, piece limits, point consistency', () => {
    let wins = 0;
    for (let g = 0; g < 200; g++) {
      const n = 3 + (g % 2);
      const bots: BotKind[] = Array.from(
        { length: n },
        (_, i) => BOT_KINDS[(g + i) % BOT_KINDS.length],
      );
      const res = simulateGame({
        seed: `fuzz-${g}`,
        bots,
        mode: g % 3 === 0 ? 'basic' : 'full',
        maxRounds: 150,
        onStep: (s) => checkInvariants(s),
      });
      expect(res.illegalBotActions).toBe(0);
      if (res.winner !== null) {
        wins++;
        expect(res.points[res.winner]).toBeGreaterThanOrEqual(10);
      }
    }
    expect(wins).toBeGreaterThan(150);
  });

  it('every bot kind returns a legal action from the initial position', () => {
    const s = newGame();
    for (const kind of BOT_KINDS) {
      const a = botDecide(kind, getPlayerView(s, 'a'), 1);
      expect(applyAction(s, a).ok).toBe(true);
    }
  });
});
