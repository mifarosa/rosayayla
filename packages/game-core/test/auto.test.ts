import { describe, expect, it } from 'vitest';
import { applyAction, autoDecide, getPlayerView, getWaitingPlayers } from '../src/index';
import { newGame } from './helpers';

describe('autoDecide (turn timeout policy)', () => {
  it('always produces a legal action and keeps the game moving', () => {
    for (const seed of ['t1', 't2', 't3']) {
      let state = newGame({ seed, board: 'random' });
      for (let i = 0; i < 400 && state.phase !== 'gameOver'; i++) {
        const id = getWaitingPlayers(state)[0];
        const action = autoDecide(getPlayerView(state, id), seed);
        expect(action.type).not.toBe('offerTrade');
        const res = applyAction(state, action);
        expect(res.ok, `${seed} step ${state.step}: ${JSON.stringify(action)}`).toBe(true);
        if (res.ok) state = res.state;
      }
      expect(state.round).toBeGreaterThan(5);
    }
  });
});
