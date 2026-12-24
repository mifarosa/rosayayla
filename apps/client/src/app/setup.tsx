import React, { useState } from 'react';
import { TextInput, View } from 'react-native';
import { AdBanner } from '../ads/AdBanner';
import { router } from 'expo-router';
import { tr, type BotKind, type GameMode } from '@rosayayla/game-core';
import { Button, Chip, Panel, Screen, Title, useUiStyles } from '../components/ui';
import { useLocalGame } from '../game/localGame';
import { useSettings } from '../game/settings';
import { useTheme } from '../theme';
import { Text } from '../components/Text';

export default function SetupScreen() {
  const { c } = useTheme();
  const styles = useUiStyles();
  const settings = useSettings();
  const start = useLocalGame((s) => s.start);
  const [name, setName] = useState(settings.playerName);
  const [players, setPlayers] = useState(4);
  const [mode, setMode] = useState<GameMode>('full');
  const [difficulty, setDifficulty] = useState<BotKind>('normal');
  const [board, setBoard] = useState<'random' | 'starter'>('random');

  return (
    <Screen footer={<AdBanner />}>
      <Title>{tr.ui.newGame}</Title>
      <Panel>
        <Text style={styles.label}>{tr.ui.yourName}</Text>
        <TextInput
          testID="name-input"
          value={name}
          onChangeText={setName}
          placeholder={tr.ui.defaultName}
          maxLength={20}
          style={{
            minHeight: 44,
            borderWidth: 2,
            borderColor: c.line,
            borderRadius: 10,
            paddingHorizontal: 12,
            fontSize: 16,
            backgroundColor: c.surface,
            color: c.ink,
          }}
        />
      </Panel>
      <Panel>
        <Text style={styles.label}>{tr.ui.playerCount}</Text>
        <View style={styles.row}>
          {[3, 4].map((n) => (
            <Chip
              key={n}
              testID={`players-${n}`}
              label={String(n)}
              selected={players === n}
              onPress={() => setPlayers(n)}
            />
          ))}
        </View>
      </Panel>
      <Panel>
        <Text style={styles.label}>{tr.ui.mode}</Text>
        <View style={styles.row}>
          {(['full', 'basic'] as const).map((m) => (
            <Chip
              key={m}
              testID={`mode-${m}`}
              label={tr.modes[m]}
              selected={mode === m}
              onPress={() => setMode(m)}
            />
          ))}
        </View>
        <Text style={styles.body}>{tr.modeDescriptions[mode]}</Text>
      </Panel>
      <Panel>
        <Text style={styles.label}>{tr.ui.difficulty}</Text>
        <View style={styles.row}>
          {(['easy', 'normal', 'hard'] as const).map((d) => (
            <Chip
              key={d}
              testID={`difficulty-${d}`}
              label={tr.bots[d]}
              selected={difficulty === d}
              onPress={() => setDifficulty(d)}
            />
          ))}
        </View>
      </Panel>
      <Panel>
        <Text style={styles.label}>{tr.ui.board}</Text>
        <View style={styles.row}>
          <Chip
            label={tr.ui.boardRandom}
            selected={board === 'random'}
            onPress={() => setBoard('random')}
          />
          <Chip
            testID="board-starter"
            label={tr.ui.boardStarter}
            selected={board === 'starter'}
            onPress={() => setBoard('starter')}
          />
        </View>
      </Panel>
      <Button
        testID="start-game"
        label={tr.ui.start}
        onPress={() => {
          settings.set({ playerName: name.trim() });
          start({ playerName: name, players, mode, difficulty, board });
          router.replace('/game');
        }}
      />
      <Button label={tr.ui.back} variant="ghost" onPress={() => router.back()} />
    </Screen>
  );
}
