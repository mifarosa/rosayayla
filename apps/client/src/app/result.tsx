import React from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { format, getPlayerView, tr } from '@rosayayla/game-core';
import { Button, Panel, Screen, Title, styles } from '../components/ui';
import { useLocalGame } from '../game/localGame';
import { colors, playerColors } from '../theme/colors';
import { scoreRows } from '../game/score';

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
  const rows = scoreRows(view);
  const winner = view.winner;
  return (
    <Screen>
      <Title
        sub={
          winner !== null
            ? winner === view.me
              ? tr.ui.youWon
              : format(tr.ui.winner, { name: view.players[winner].name })
            : undefined
        }
      >
        {tr.ui.gameOverTitle}
      </Title>
      <Panel>
        <Text style={styles.label}>{tr.ui.breakdown}</Text>
        {rows.map((r) => (
          <View
            key={r.seat}
            testID={`score-${r.seat}`}
            style={{
              borderBottomWidth: 1,
              borderBottomColor: colors.line,
              paddingVertical: 8,
              gap: 2,
            }}
          >
            <Text
              style={{
                fontSize: 17,
                fontWeight: '800',
                color: playerColors[r.seat] === '#F2F2F2' ? colors.ink : playerColors[r.seat],
              }}
            >
              {r.seat === winner ? '🏆 ' : ''}
              {r.name} — {r.total} {tr.ui.points}
            </Text>
            <Text style={styles.body}>
              {tr.pieces.house} {r.house} · {tr.pieces.mansion} {r.mansion} · {tr.pieces.dairy}{' '}
              {r.dairy}
            </Text>
            <Text style={styles.body}>
              {r.longestPath
                ? `${tr.awards.longestPath} +${view.config.points.longestPath} · `
                : ''}
              {r.strongestFold
                ? `${tr.awards.strongestFold} +${view.config.points.strongestFold} · `
                : ''}
              {tr.ui.hiddenPoints}: {r.hidden}
            </Text>
          </View>
        ))}
      </Panel>
      <Button label={tr.ui.playAgain} onPress={() => router.replace('/setup')} />
      <Button label={tr.ui.mainMenu} variant="ghost" onPress={() => router.replace('/')} />
    </Screen>
  );
}
