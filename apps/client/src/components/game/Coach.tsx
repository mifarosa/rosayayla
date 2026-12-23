// Contextual tutorial tips shown during the tutorial game.

import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { activePendingFor, tr, type PlayerView } from '@rosayayla/game-core';
import { useSettings } from '../../game/settings';
import { useTheme } from '../../theme';
import { Text } from '../Text';

type TipKey = keyof typeof tr.tutorial;

function tipFor(view: PlayerView, seen: Set<TipKey>): TipKey | null {
  const me = view.me!;
  const pending = activePendingFor(view, me);
  const candidates: TipKey[] = [];
  if (!seen.has('intro')) candidates.push('intro');
  if (pending?.kind === 'moveWolf') candidates.push('wolf');
  if (pending?.kind === 'discard') candidates.push('discard');
  if (view.phase === 'setup' && view.current === me) {
    candidates.push(view.setup?.expect === 'house' ? 'setupHouse' : 'setupPath');
  }
  if (view.phase === 'roll' && view.current === me) candidates.push('roll');
  if (view.phase === 'main' && view.current === me && !pending) {
    if (view.round >= 2 && view.mode === 'full') candidates.push('season');
    candidates.push('build', 'trade', 'endTurn');
  }
  if (view.round >= 4) candidates.push('done');
  return candidates.find((k) => !seen.has(k)) ?? null;
}

export function Coach({ view }: { view: PlayerView }) {
  const { c } = useTheme();
  const [seen, setSeen] = useState<Set<TipKey>>(new Set());
  const [closed, setClosed] = useState(false);
  const setSettings = useSettings((s) => s.set);
  if (closed) return null;
  const tip = tipFor(view, seen);
  if (!tip) return null;
  const finish = () => {
    setClosed(true);
    setSettings({ tutorialDone: true });
  };
  return (
    <View
      testID="coach"
      style={{
        backgroundColor: c.secondary,
        padding: 12,
        gap: 8,
        borderBottomWidth: 3,
        borderBottomColor: c.accent,
      }}
    >
      <Text style={{ color: c.surface, fontSize: 15, lineHeight: 21 }}>{tr.tutorial[tip]}</Text>
      <View style={{ flexDirection: 'row', gap: 12, justifyContent: 'flex-end' }}>
        <Pressable
          onPress={finish}
          style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}
        >
          <Text style={{ color: c.bgAlt }}>{tr.tutorial.skip}</Text>
        </Pressable>
        <Pressable
          testID="coach-ok"
          onPress={() => (tip === 'done' ? finish() : setSeen(new Set([...seen, tip])))}
          style={{
            minHeight: 44,
            justifyContent: 'center',
            paddingHorizontal: 14,
            backgroundColor: c.accent,
            borderRadius: 10,
          }}
        >
          <Text style={{ color: c.ink, fontWeight: '800' }}>{tr.tutorial.gotIt}</Text>
        </Pressable>
      </View>
    </View>
  );
}
