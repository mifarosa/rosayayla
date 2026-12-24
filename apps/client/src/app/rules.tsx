import React from 'react';
import { View } from 'react-native';
import { AdBanner } from '../ads/AdBanner';
import { router } from 'expo-router';
import Svg, { G } from 'react-native-svg';
import { RESOURCES, tr } from '@rosayayla/game-core';
import { Button, Panel, Screen, Title, useUiStyles } from '../components/ui';
import { ResourceGlyph } from '../components/glyphs';
import { Text } from '../components/Text';

export default function RulesScreen() {
  const styles = useUiStyles();
  return (
    <Screen footer={<AdBanner />}>
      <Title>{tr.ui.rules}</Title>
      <Panel>
        <View style={styles.row}>
          {RESOURCES.map((r) => (
            <View key={r} style={{ alignItems: 'center', width: 64 }}>
              <Svg width={36} height={36} viewBox="0 0 24 24">
                <G>
                  <ResourceGlyph resource={r} />
                </G>
              </Svg>
              <Text style={{ fontSize: 12 }}>{tr.resources[r]}</Text>
            </View>
          ))}
        </View>
      </Panel>
      {tr.rules.map((sec) => (
        <Panel key={sec.title}>
          <Text style={{ fontSize: 18, fontWeight: '800' }}>{sec.title}</Text>
          <Text style={styles.body}>{sec.body}</Text>
        </Panel>
      ))}
      <Button label={tr.ui.tutorial} variant="secondary" onPress={() => router.push('/tutorial')} />
      <Button label={tr.ui.back} variant="ghost" onPress={() => router.back()} />
    </Screen>
  );
}
