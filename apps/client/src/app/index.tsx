import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Svg from 'react-native-svg';
import { tr } from '@rosayayla/game-core';
import { Button, Screen, Title } from '../components/ui';
import { AdBanner } from '../ads/AdBanner';
import { Logo } from '../components/Logo';
import { hasSavedGame, useLocalGame } from '../game/localGame';
import { useSettings } from '../game/settings';
import { useTheme } from '../theme';
import { Text } from '../components/Text';

export default function MainMenu() {
  const { c } = useTheme();
  const [saved, setSaved] = useState(false);
  const resume = useLocalGame((s) => s.resume);
  const tutorialDone = useSettings((s) => s.tutorialDone);
  useFocusEffect(
    useCallback(() => {
      hasSavedGame().then(setSaved);
    }, []),
  );
  return (
    <Screen footer={<AdBanner />}>
      <View style={{ alignItems: 'center', marginTop: 24 }}>
        <Svg width={160} height={160} viewBox="0 0 100 100">
          <Logo />
        </Svg>
      </View>
      <Title sub={tr.tagline}>{tr.appName}</Title>
      {saved && (
        <Button
          testID="continue"
          label={tr.ui.continueGame}
          onPress={async () => {
            if (await resume()) router.push('/game');
          }}
        />
      )}
      <Button
        testID="single-player"
        label={tr.ui.singlePlayer}
        onPress={() => router.push('/setup')}
      />
      <Button
        testID="online"
        label={tr.ui.online}
        variant="secondary"
        onPress={() => router.push('/online')}
      />
      <Button
        label={tr.ui.tutorial}
        variant={tutorialDone ? 'ghost' : 'secondary'}
        onPress={() => router.push('/tutorial')}
      />
      <Button label={tr.ui.howToPlay} variant="ghost" onPress={() => router.push('/rules')} />
      <Button label={tr.ui.settings} variant="ghost" onPress={() => router.push('/settings')} />
      <Text style={{ textAlign: 'center', color: c.onBgSoft, marginTop: 12, fontSize: 12 }}>
        v0.1
      </Text>
    </Screen>
  );
}
