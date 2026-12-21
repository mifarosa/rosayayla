import React from 'react';
import { Text } from 'react-native';
import { router } from 'expo-router';
import { tr } from '@rosayayla/game-core';
import { Button, Screen, Title, styles } from '../components/ui';

export default function OnlinePlaceholder() {
  return (
    <Screen>
      <Title>{tr.ui.online}</Title>
      <Text style={styles.body}>{tr.ui.serverUnavailable}</Text>
      <Button label={tr.ui.back} variant="ghost" onPress={() => router.back()} />
    </Screen>
  );
}
