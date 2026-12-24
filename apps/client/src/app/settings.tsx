import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { tr } from '@rosayayla/game-core';
import { Button, Chip, Panel, Screen, Title, useUiStyles } from '../components/ui';
import { useSettings, type BotSpeed } from '../game/settings';
import { Text } from '../components/Text';
import { ThemePicker } from '../components/ThemePicker';
import { showPrivacyOptions, useAds } from '../ads';

export default function SettingsScreen() {
  const styles = useUiStyles();
  const s = useSettings();
  const privacyOptions = useAds((a) => a.privacyOptions);
  const speeds: [BotSpeed, string][] = [
    ['slow', tr.ui.slow],
    ['normal', tr.ui.normalSpeed],
    ['fast', tr.ui.fast],
  ];
  return (
    <Screen>
      <Title>{tr.ui.settings}</Title>
      <Panel>
        <Text style={styles.label}>{tr.ui.appearance}</Text>
        <ThemePicker />
      </Panel>
      <Panel>
        <Text style={styles.label}>{tr.ui.botSpeed}</Text>
        <View style={styles.row}>
          {speeds.map(([k, label]) => (
            <Chip
              key={k}
              label={label}
              selected={s.botSpeed === k}
              onPress={() => s.set({ botSpeed: k })}
            />
          ))}
        </View>
      </Panel>
      <Panel>
        <Text style={styles.label}>{tr.ui.animations}</Text>
        <View style={styles.row}>
          <Chip
            label={tr.ui.on}
            selected={s.animations}
            onPress={() => s.set({ animations: true })}
          />
          <Chip
            label={tr.ui.off}
            selected={!s.animations}
            onPress={() => s.set({ animations: false })}
          />
        </View>
      </Panel>
      <Button
        label={tr.ui.resetTutorial}
        variant="ghost"
        onPress={() => s.set({ tutorialDone: false })}
      />
      {privacyOptions && (
        <Button
          testID="privacy-options"
          label={tr.ui.privacyOptions}
          variant="ghost"
          onPress={() => void showPrivacyOptions()}
        />
      )}
      <Button label={tr.ui.back} variant="ghost" onPress={() => router.back()} />
    </Screen>
  );
}
