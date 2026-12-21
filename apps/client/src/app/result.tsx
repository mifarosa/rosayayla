import React from 'react';
import { router } from 'expo-router';
import { getPlayerView, tr } from '@rosayayla/game-core';
import { Button, Screen } from '../components/ui';
import { ResultTitle, ScoreBreakdown } from '../components/ScoreBreakdown';
import { useLocalGame } from '../game/localGame';

export default function ResultScreen() {
  const { game, humanId } = useLocalGame();
  if (!game) {
    return (
      <Screen>
        <Button label={tr.ui.mainMenu} onPress={() => router.replace('/')} />
      </Screen>
    );
  }
  const view = getPlayerView(game, humanId);
  return (
    <Screen>
      <ResultTitle view={view} />
      <ScoreBreakdown view={view} />
      <Button label={tr.ui.playAgain} onPress={() => router.replace('/setup')} />
      <Button label={tr.ui.mainMenu} variant="ghost" onPress={() => router.replace('/')} />
    </Screen>
  );
}
