import { useEffect } from 'react';
import { router } from 'expo-router';
import { tr } from '@rosayayla/game-core';
import { useLocalGame } from '../game/localGame';
import { useSettings } from '../game/settings';

/** Starts the tutorial game: starter board, basic mode, easy bots. */
export default function TutorialRoute() {
  const start = useLocalGame((s) => s.start);
  const name = useSettings((s) => s.playerName);
  useEffect(() => {
    start({
      playerName: name || tr.ui.defaultName,
      players: 3,
      mode: 'basic',
      difficulty: 'easy',
      board: 'starter',
      seed: 'tutorial',
      tutorial: true,
    });
    router.replace('/game');
  }, [start, name]);
  return null;
}
