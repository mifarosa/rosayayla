// End-of-game title and per-player score breakdown (local and online results).

import React from 'react';
import { View } from 'react-native';
import { format, tr, type PlayerView } from '@rosayayla/game-core';
import { scoreRows } from '../game/score';
import { Panel, Title, useUiStyles } from './ui';
import { useTheme } from '../theme';
import { Text } from './Text';
import { Icon } from './glyphs';

export function ResultTitle({ view }: { view: PlayerView }) {
  const winner = view.winner;
  return (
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
  );
}

export function ScoreBreakdown({ view }: { view: PlayerView }) {
  const t = useTheme();
  const { c } = t;
  const styles = useUiStyles();
  const rows = scoreRows(view);
  const winner = view.winner;
  return (
    <Panel>
      <Text style={styles.label}>{tr.ui.breakdown}</Text>
      {rows.map((r) => (
        <View
          key={r.seat}
          testID={`score-${r.seat}`}
          style={{
            borderBottomWidth: 1,
            borderBottomColor: c.line,
            paddingVertical: 8,
            gap: 2,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {r.seat === winner && <Icon name="trophy" size={20} color={c.accent} />}
            <Text
              style={{
                fontSize: 17,
                fontWeight: '800',
                color: t.playerText[r.seat],
              }}
            >
              {r.name} — {r.total} {tr.ui.points}
            </Text>
          </View>
          <Text style={styles.body}>
            {tr.pieces.house} {r.house} · {tr.pieces.mansion} {r.mansion} · {tr.pieces.dairy}{' '}
            {r.dairy}
          </Text>
          <Text style={styles.body}>
            {r.longestPath ? `${tr.awards.longestPath} +${view.config.points.longestPath} · ` : ''}
            {r.strongestFold
              ? `${tr.awards.strongestFold} +${view.config.points.strongestFold} · `
              : ''}
            {tr.ui.hiddenPoints}: {r.hidden}
          </Text>
        </View>
      ))}
    </Panel>
  );
}
