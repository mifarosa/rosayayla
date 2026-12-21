// Heads-up display pieces: season bar, scoreboard, hand, dice and event banner.

import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  FadeOutUp,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { G } from 'react-native-svg';
import {
  RESOURCES,
  activeEvent,
  currentSeason,
  format,
  tr,
  type EventCardType,
  type PlayerView,
  type Season,
} from '@rosayayla/game-core';
import { colors, playerColors, playerStroke } from '../../theme/colors';
import { CardGlyph, DieFace, HouseShape } from '../glyphs';
import { ResourceBadge } from '../ui';
import type { LogEntry } from '../../game/controller';

const SEASON_ICON: Record<Season, string> = {
  spring: '🌷',
  summer: '☀️',
  autumn: '🍂',
  winter: '❄️',
};
const GOOD: EventCardType[] = [
  'fertileRain',
  'fair',
  'travelingCraftsman',
  'springFestival',
  'caravan',
];
const BAD: EventCardType[] = ['hail', 'drought', 'harshWinter', 'wolfPack'];

export function eventKind(e: EventCardType): 'good' | 'bad' | 'interactive' {
  return GOOD.includes(e) ? 'good' : BAD.includes(e) ? 'bad' : 'interactive';
}

export function SeasonBar({ view, onPress }: { view: PlayerView; onPress: () => void }) {
  const season = currentSeason(view);
  const ev = activeEvent(view);
  const roundNo = view.phase === 'setup' ? null : view.round + 1;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={hud.seasonBar}
      testID="season-bar"
    >
      <Text style={hud.seasonText}>
        {season
          ? `${SEASON_ICON[season]} ${tr.seasons[season]}`
          : view.phase === 'setup'
            ? tr.phases.setup
            : tr.modes.basic}
      </Text>
      {ev && (
        <View style={[hud.eventPill, { backgroundColor: kindColor(eventKind(ev)) }]}>
          <Text style={hud.eventPillText}>{tr.events[ev]}</Text>
        </View>
      )}
      <View style={{ flex: 1 }} />
      {roundNo !== null && <Text style={hud.roundText}>{format(tr.ui.round, { n: roundNo })}</Text>}
    </Pressable>
  );
}

export function kindColor(k: 'good' | 'bad' | 'interactive'): string {
  return k === 'good' ? colors.ok : k === 'bad' ? colors.danger : colors.indigo;
}

export function Scoreboard({ view, botSeats }: { view: PlayerView; botSeats: boolean[] }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0 }}
      contentContainerStyle={hud.scoreRow}
      testID="scoreboard"
    >
      {view.players.map((p, seat) => {
        const active = view.current === seat && view.phase !== 'gameOver';
        const headman = view.seasonState?.event === 'headman' && view.seasonState.headman === seat;
        return (
          <View
            key={p.id}
            style={[
              hud.playerChip,
              active && { borderColor: colors.madder, backgroundColor: '#FFF3DA' },
            ]}
            accessibilityLabel={`${p.name}, ${p.visiblePoints} ${tr.ui.points}`}
          >
            <Svg width={22} height={22} viewBox="-1.2 -1.2 2.4 2.4">
              <G>
                <HouseShape fill={playerColors[seat]} stroke={playerStroke[seat]} />
              </G>
            </Svg>
            <View>
              <Text style={hud.playerName} numberOfLines={1}>
                {seat === view.me ? tr.ui.you : p.name}
                {botSeats[seat] ? ' 🤖' : ''}
                {headman ? ' 🎖️' : ''}
              </Text>
              <Text style={hud.playerMeta}>
                ⭐ {p.visiblePoints}
                {p.totalPoints !== null && p.totalPoints !== p.visiblePoints
                  ? ` (${p.totalPoints})`
                  : ''}{' '}
                · 🂠 {p.resourceCount} · 📜 {p.devCardCount}
              </Text>
              <Text style={hud.playerMeta}>
                {view.awards.longestPath === seat ? '🛤️ ' : ''}
                {view.awards.strongestFold === seat ? '🐕 ' : ''}
                {tr.ui.longestPathShort} {p.longestPath} · {tr.ui.shepherdDogs} {p.playedDogs}
              </Text>
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

export function Hand({ view }: { view: PlayerView }) {
  const me = view.me;
  if (me === null) return null;
  const res = view.players[me].resources!;
  const cards =
    (view.players[me].devCards?.length ?? 0) + (view.players[me].newDevCards?.length ?? 0);
  return (
    <View style={hud.hand} testID="hand">
      {RESOURCES.map((r) => (
        <ResourceBadge key={r} resource={r} count={res[r]} dim={res[r] === 0} />
      ))}
      <View style={[hud.cardBadge]} accessibilityLabel={`${tr.ui.devCards} ${cards}`}>
        <Svg width={22} height={22} viewBox="0 0 24 24">
          <CardGlyph />
        </Svg>
        <Text style={hud.cardCount}>{cards}</Text>
      </View>
    </View>
  );
}

export function Dice({
  dice,
  seq,
  animate,
}: {
  dice: [number, number] | null;
  seq: number;
  animate: boolean;
}) {
  const rot = useSharedValue(0);
  const scale = useSharedValue(1);
  useEffect(() => {
    if (!dice || !animate) return;
    rot.value = 0;
    rot.value = withTiming(360, { duration: 500, easing: Easing.out(Easing.cubic) });
    scale.value = withSequence(
      withTiming(1.3, { duration: 200 }),
      withTiming(1, { duration: 250 }),
    );
  }, [seq]);
  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rot.value}deg` }, { scale: scale.value }],
  }));
  if (!dice) return <View style={{ width: 76 }} />;
  return (
    <Animated.View
      style={[{ flexDirection: 'row', gap: 4 }, style]}
      testID="dice"
      accessibilityLabel={`${dice[0]} + ${dice[1]}`}
    >
      <DieFace value={dice[0]} size={34} />
      <DieFace value={dice[1]} size={34} color="#F6E6C8" />
    </Animated.View>
  );
}

/** Banner shown when a new season starts (with the revealed village event). */
export function EventBanner({
  season,
  event,
  onClose,
}: {
  season: Season;
  event: EventCardType | null;
  onClose: () => void;
}) {
  useEffect(() => {
    const t = setTimeout(onClose, 4500);
    return () => clearTimeout(t);
  }, [onClose]);
  const kind = event ? eventKind(event) : null;
  return (
    <Animated.View
      entering={FadeInDown.duration(400)}
      exiting={FadeOutUp.duration(300)}
      style={hud.bannerWrap}
      testID="event-banner"
    >
      <Pressable
        onPress={onClose}
        style={[hud.banner, kind && { borderColor: kindColor(kind) }]}
        accessibilityRole="alert"
      >
        <Text style={hud.bannerSeason}>
          {SEASON_ICON[season]} {tr.seasons[season]}
        </Text>
        <Text style={hud.bannerEffect}>{tr.seasonEffects[season]}</Text>
        {event ? (
          <>
            <Text style={[hud.bannerKind, { color: kindColor(kind!) }]}>
              {tr.eventKinds[kind!]}
            </Text>
            <Text style={hud.bannerEvent}>{tr.events[event]}</Text>
            <Text style={hud.bannerDesc}>{tr.eventDescriptions[event]}</Text>
          </>
        ) : (
          <Text style={hud.bannerDesc}>{tr.ui.noEvent}</Text>
        )}
      </Pressable>
    </Animated.View>
  );
}

export function GameLog({ log }: { log: LogEntry[] }) {
  const [ref, setRef] = useState<React.ComponentRef<typeof ScrollView> | null>(null);
  useEffect(() => {
    ref?.scrollToEnd({ animated: false });
  }, [log.length, ref]);
  return (
    <ScrollView ref={setRef} style={{ maxHeight: 420 }} testID="game-log">
      {log.map((l) => (
        <Text key={l.id} style={hud.logLine}>
          • {l.text}
        </Text>
      ))}
    </ScrollView>
  );
}

export function SeasonInfo({ view }: { view: PlayerView }) {
  const season = currentSeason(view);
  const ev = activeEvent(view);
  return (
    <View style={{ gap: 8 }}>
      {season ? (
        <>
          <Text style={hud.infoTitle}>
            {SEASON_ICON[season]} {tr.seasons[season]}
          </Text>
          <Text style={hud.infoBody}>{tr.seasonEffects[season]}</Text>
        </>
      ) : (
        <Text style={hud.infoBody}>{tr.modeDescriptions[view.mode]}</Text>
      )}
      {ev && (
        <>
          <Text style={[hud.infoTitle, { color: kindColor(eventKind(ev)) }]}>{tr.events[ev]}</Text>
          <Text style={hud.infoBody}>{tr.eventDescriptions[ev]}</Text>
        </>
      )}
      {ev === 'imece' && view.me !== null && (
        <Text style={hud.infoBody}>
          {format(tr.ui.imeceProgress, { n: view.seasonState!.imece[view.me] })}
        </Text>
      )}
      {view.fountains.length > 0 && (
        <Text style={hud.infoBody}>
          ⛲ {tr.ui.fountain}:{' '}
          {view.fountains.map((f) => tr.terrains[view.hexes[f.hex].terrain]).join(', ')}
        </Text>
      )}
      <Text style={hud.infoTitle}>{tr.ui.bank}</Text>
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        {RESOURCES.map((r) => (
          <ResourceBadge key={r} resource={r} count={view.bank[r]} size={20} />
        ))}
      </View>
    </View>
  );
}

const hud = StyleSheet.create({
  seasonBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: colors.panel,
    borderBottomWidth: 2,
    borderBottomColor: colors.line,
    minHeight: 44,
  },
  seasonText: { fontSize: 16, fontWeight: '800', color: colors.ink },
  roundText: { fontSize: 14, color: colors.inkSoft, fontWeight: '600' },
  eventPill: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3 },
  eventPillText: { color: colors.white, fontWeight: '700', fontSize: 13 },
  scoreRow: { gap: 6, paddingHorizontal: 8, paddingVertical: 6 },
  playerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 2,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: colors.panel,
    minWidth: 130,
  },
  playerName: { fontWeight: '800', color: colors.ink, fontSize: 13, maxWidth: 120 },
  playerMeta: { fontSize: 11, color: colors.inkSoft },
  hand: {
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
    flexWrap: 'wrap',
    paddingVertical: 6,
  },
  cardBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    borderWidth: 2,
    borderColor: colors.indigo,
    borderRadius: 10,
    paddingHorizontal: 4,
    paddingVertical: 2,
    backgroundColor: colors.white,
  },
  cardCount: { fontSize: 16, fontWeight: '800', color: colors.ink },
  bannerWrap: {
    position: 'absolute',
    top: 70,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 10,
  },
  banner: {
    maxWidth: 420,
    marginHorizontal: 16,
    backgroundColor: colors.panel,
    borderWidth: 4,
    borderColor: colors.saffron,
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    gap: 4,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 6,
  },
  bannerSeason: { fontSize: 26, fontWeight: '800', color: colors.madder },
  bannerEffect: { fontSize: 14, color: colors.inkSoft, textAlign: 'center' },
  bannerKind: { fontSize: 13, fontWeight: '800', marginTop: 8, textTransform: 'uppercase' },
  bannerEvent: { fontSize: 22, fontWeight: '800', color: colors.ink },
  bannerDesc: { fontSize: 15, color: colors.ink, textAlign: 'center' },
  logLine: { fontSize: 14, color: colors.ink, paddingVertical: 2 },
  infoTitle: { fontSize: 17, fontWeight: '800', color: colors.ink },
  infoBody: { fontSize: 15, color: colors.ink, lineHeight: 21 },
});
