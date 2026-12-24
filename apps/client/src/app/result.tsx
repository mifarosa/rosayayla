import React, { useEffect } from 'react';
import { router } from 'expo-router';
import { getPlayerView, tr } from '@rosayayla/game-core';
import { Button, Screen } from '../components/ui';
import { ResultTitle, ScoreBreakdown } from '../components/ScoreBreakdown';
import { useLocalGame } from '../game/localGame';
import { AdBanner } from '../ads/AdBanner';
import { showInterstitialAfterGame, useAds } from '../ads';

export default function ResultScreen() {
  const { game, humanId } = useLocalGame();
  const finished = !!game;
  useEffect(() => {
    if (finished) useAds.getState().gameFinished();
  }, [finished]);
  if (!game) {
    return (
      <Screen>
        <Button label={tr.ui.mainMenu} onPress={() => router.replace('/')} />
      </Screen>
    );
  }
  const view = getPlayerView(game, humanId);
  // The break after a finished game is the only place a full-screen ad may appear.
  const leave = (to: '/setup' | '/') => {
    showInterstitialAfterGame();
    router.replace(to);
  };
  return (
    <Screen footer={<AdBanner />}>
      <ResultTitle view={view} />
      <ScoreBreakdown view={view} />
      <Button label={tr.ui.playAgain} onPress={() => leave('/setup')} />
      <Button label={tr.ui.mainMenu} variant="ghost" onPress={() => leave('/')} />
    </Screen>
  );
}
