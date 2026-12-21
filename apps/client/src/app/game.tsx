import React, { useEffect, useMemo } from 'react';
import { router } from 'expo-router';
import { getPlayerView } from '@rosayayla/game-core';
import { GameScreen } from '../components/game/GameScreen';
import { Coach } from '../components/game/Coach';
import { useLocalGame } from '../game/localGame';
import type { GameController } from '../game/controller';

export default function LocalGameRoute() {
  const store = useLocalGame();
  const view = useMemo(
    () => (store.game ? getPlayerView(store.game, store.humanId) : null),
    [store.game, store.humanId],
  );

  useEffect(() => {
    if (!store.game) {
      store.resume().then((ok) => {
        if (!ok) router.replace('/');
      });
    }
  }, []);

  useEffect(() => {
    if (view?.phase === 'gameOver') {
      const t = setTimeout(() => router.replace('/result'), 1800);
      return () => clearTimeout(t);
    }
  }, [view?.phase]);

  const ctrl: GameController = {
    view,
    me: store.humanId,
    log: store.log,
    lastEvents: store.lastEvents,
    eventSeq: store.eventSeq,
    error: store.error,
    botSeats: store.bots.map((b) => b !== null),
    dispatch: store.dispatch,
    onExit: () => router.replace('/'),
    clearError: store.clearError,
  };
  return (
    <GameScreen ctrl={ctrl} header={store.tutorial && view ? <Coach view={view} /> : undefined} />
  );
}
