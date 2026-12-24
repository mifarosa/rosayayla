import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { format, tr } from '@rosayayla/game-core';
import { Button, Panel, Screen, TextField, Title, useUiStyles } from '../components/ui';
import { AdBanner } from '../ads/AdBanner';
import { lastRoomCode, useOnlineGame } from '../game/onlineGame';
import { useSettings } from '../game/settings';
import { useTheme } from '../theme';
import { Text } from '../components/Text';

export default function OnlineMenu() {
  const { c } = useTheme();
  const styles = useUiStyles();
  const params = useLocalSearchParams<{ code?: string }>();
  const settings = useSettings();
  const online = useOnlineGame();
  const [name, setName] = useState(settings.playerName);
  const [code, setCode] = useState((params.code ?? '').toUpperCase());
  const [last, setLast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void lastRoomCode().then(setLast);
    online.clearError();
  }, []);

  const enter = async (fn: () => Promise<unknown>) => {
    settings.set({ playerName: name.trim() });
    setBusy(true);
    const ok = await fn();
    setBusy(false);
    if (ok) router.push('/room');
  };
  const nick = name.trim() || tr.ui.defaultName;

  return (
    <Screen footer={<AdBanner />}>
      <Title sub={tr.ui.onlineIntro}>{tr.ui.online}</Title>
      <Panel>
        <Text style={styles.label}>{tr.ui.nickname}</Text>
        <TextField
          testID="nickname-input"
          value={name}
          onChangeText={setName}
          placeholder={tr.ui.defaultName}
          maxLength={20}
        />
      </Panel>
      <Button
        testID="create-room"
        label={tr.ui.createRoom}
        disabled={busy}
        onPress={() => enter(() => online.create(nick))}
      />
      <Panel>
        <Text style={styles.label}>{tr.ui.roomCode}</Text>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <TextField
              testID="code-input"
              value={code}
              onChangeText={(v) => setCode(v.toUpperCase())}
              placeholder="ABC234"
              maxLength={6}
              autoCapitalize="characters"
              onSubmitEditing={() => code.length === 6 && enter(() => online.join(code, nick))}
            />
          </View>
          <Button
            testID="join-room"
            small
            label={tr.ui.joinRoom}
            disabled={busy || code.trim().length !== 6}
            onPress={() => enter(() => online.join(code, nick))}
          />
        </View>
      </Panel>
      {last && (
        <Button
          variant="secondary"
          label={format(tr.ui.rejoinRoom, { code: last })}
          disabled={busy}
          onPress={() => enter(() => online.join(last, nick))}
        />
      )}
      {(busy || !!online.error) && (
        <Panel>
          {busy && <Text style={styles.body}>{tr.ui.connecting}</Text>}
          {online.error && (
            <Text testID="online-error" style={[styles.body, { color: c.danger }]}>
              {online.error}
            </Text>
          )}
        </Panel>
      )}
      <Button label={tr.ui.back} variant="ghost" onPress={() => router.replace('/')} />
    </Screen>
  );
}
