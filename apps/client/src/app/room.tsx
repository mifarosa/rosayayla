import React, { useEffect, useState } from 'react';
import { Platform, Share, View } from 'react-native';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { format, tr, type BotKind } from '@rosayayla/game-core';
import { GameScreen } from '../components/game/GameScreen';
import { ResultTitle, ScoreBreakdown } from '../components/ScoreBreakdown';
import { Button, Chip, Panel, Screen, Title, useUiStyles } from '../components/ui';
import type { GameController } from '../game/controller';
import { shareLink, useOnlineGame } from '../game/onlineGame';
import { useTheme } from '../theme';
import { Text } from '../components/Text';
import { AdBanner } from '../ads/AdBanner';
import { showInterstitialAfterGame, useAds } from '../ads';

function Lobby() {
  const t = useTheme();
  const { c } = t;
  const styles = useUiStyles();
  const online = useOnlineGame();
  const info = online.info!;
  const isHost = info.you === info.hostSeat;
  const link = shareLink(info.code);
  const [copied, setCopied] = useState(false);
  const s = info.settings;

  const share = async () => {
    const message = format(tr.ui.shareMessage, { code: info.code, link });
    if (Platform.OS !== 'web') {
      await Share.share({ message });
      return;
    }
    const nav = globalThis.navigator as Navigator | undefined;
    if (nav?.share) {
      await nav.share({ text: message, url: link }).catch(() => undefined);
    } else {
      await Clipboard.setStringAsync(link);
      setCopied(true);
    }
  };

  return (
    <Screen>
      <Title sub={isHost ? undefined : tr.ui.waitingForHost}>
        {format(tr.ui.roomTitle, { code: info.code })}
      </Title>
      <Panel>
        <Text
          testID="room-code"
          style={{
            fontSize: 34,
            fontWeight: '900',
            letterSpacing: 6,
            color: c.primary,
            textAlign: 'center',
          }}
        >
          {info.code}
        </Text>
        <Button
          variant="secondary"
          label={copied ? tr.ui.copied : tr.ui.shareLink}
          onPress={() => void share()}
        />
      </Panel>
      <Panel>
        <Text style={styles.label}>{tr.ui.seats}</Text>
        {Array.from({ length: s.players }, (_, i) => {
          const seat = info.seats[i];
          return (
            <Text
              key={i}
              testID={`seat-${i}`}
              style={[
                styles.body,
                {
                  color: seat ? t.playerText[i] : c.inkSoft,
                },
              ]}
            >
              {i + 1}.{' '}
              {seat
                ? seat.name
                : s.fillBots
                  ? `${tr.ui.emptySeat} (${tr.ui.bot})`
                  : tr.ui.emptySeat}
              {seat && i === info.hostSeat ? ` · ${tr.ui.host}` : ''}
              {seat && i === info.you ? ` · ${tr.ui.you}` : ''}
              {seat && !seat.connected ? ` · ${tr.ui.seatOffline}` : ''}
            </Text>
          );
        })}
      </Panel>
      <Panel>
        <Text style={styles.label}>{tr.ui.playerCount}</Text>
        <View style={styles.row}>
          {([3, 4] as const).map((n) => (
            <Chip
              key={n}
              label={String(n)}
              selected={s.players === n}
              onPress={() => isHost && online.updateSettings({ players: n })}
            />
          ))}
        </View>
        <Text style={styles.label}>{tr.ui.mode}</Text>
        <View style={styles.row}>
          {(['full', 'basic'] as const).map((m) => (
            <Chip
              key={m}
              label={tr.modes[m]}
              selected={s.mode === m}
              onPress={() => isHost && online.updateSettings({ mode: m })}
            />
          ))}
        </View>
        <Text style={styles.label}>{tr.ui.difficulty}</Text>
        <View style={styles.row}>
          {(['easy', 'normal', 'hard'] as BotKind[]).map((d) => (
            <Chip
              key={d}
              label={tr.bots[d as 'easy' | 'normal' | 'hard']}
              selected={s.botKind === d}
              onPress={() => isHost && online.updateSettings({ botKind: d })}
            />
          ))}
        </View>
        <Chip
          testID="fill-bots"
          label={tr.ui.fillWithBots}
          selected={s.fillBots}
          onPress={() => isHost && online.updateSettings({ fillBots: !s.fillBots })}
        />
      </Panel>
      {isHost && <Button testID="start-online" label={tr.ui.startGame} onPress={online.start} />}
      {online.error && <Text style={[styles.body, { color: c.danger }]}>{online.error}</Text>}
      <Button
        label={tr.ui.leave}
        variant="ghost"
        onPress={() => {
          online.leave();
          router.replace('/online');
        }}
      />
    </Screen>
  );
}

export default function RoomRoute() {
  const online = useOnlineGame();
  const [showResult, setShowResult] = useState(false);
  const [, tick] = useState(0);

  useEffect(() => {
    if (online.phase === 'idle') router.replace('/online');
  }, [online.phase]);

  // Re-render every second for the turn countdown.
  useEffect(() => {
    if (!online.info?.turnEndsAt) return;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [online.info?.turnEndsAt]);

  useEffect(() => {
    if (online.view?.phase === 'gameOver') {
      const t = setTimeout(() => {
        setShowResult(true);
        useAds.getState().gameFinished();
      }, 1800);
      return () => clearTimeout(t);
    }
  }, [online.view?.phase]);

  if (!online.info || (online.info.status !== 'lobby' && !online.view)) {
    return (
      <Screen>
        <Title sub={online.error ?? undefined}>
          {online.phase === 'failed' ? tr.ui.serverUnavailable : tr.ui.connecting}
        </Title>
        <Button
          label={tr.ui.back}
          variant="ghost"
          onPress={() => {
            online.leave();
            router.replace('/online');
          }}
        />
      </Screen>
    );
  }
  if (online.info.status === 'lobby') return <Lobby />;

  const view = online.view!;
  if (showResult) {
    return (
      <Screen footer={<AdBanner />}>
        <ResultTitle view={view} />
        <ScoreBreakdown view={view} />
        <Button
          label={tr.ui.mainMenu}
          onPress={() => {
            online.leave();
            showInterstitialAfterGame();
            router.replace('/');
          }}
        />
      </Screen>
    );
  }

  const ctrl: GameController = {
    view,
    me: view.players[view.me!].id,
    log: online.log,
    lastEvents: online.lastEvents,
    eventSeq: online.eventSeq,
    error: online.error,
    botSeats: online.info.seats.map((s) => s.kind === 'bot' || s.takenOver),
    turnEndsAt: online.info.turnEndsAt,
    connection: online.phase === 'connected' ? 'connected' : 'reconnecting',
    dispatch: online.dispatch,
    onExit: () => {
      online.leave();
      router.replace('/');
    },
    exitLabel: tr.ui.leave,
    clearError: online.clearError,
  };
  return <GameScreen ctrl={ctrl} />;
}
