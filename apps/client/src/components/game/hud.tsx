// Heads-up display pieces: season bar, scoreboard, hand, dice, action panel and event banner.
// Each piece follows the active theme; the action panel also changes its layout per theme.

import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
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
  type Resource,
  type Season,
} from '@rosayayla/game-core';
import { makeStyles, useTheme, type Theme } from '../../theme';
import {
  CardGlyph,
  DieFace,
  HouseShape,
  Icon,
  ResourceIcon,
  SeasonGlyph,
  type IconName,
} from '../glyphs';
import { Text } from '../Text';
import { IconButton, ResourceBadge } from '../ui';
import type { LogEntry } from '../../game/controller';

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

export function kindColor(t: Theme, k: 'good' | 'bad' | 'interactive'): string {
  return k === 'good' ? t.c.ok : k === 'bad' ? t.c.danger : t.dark ? '#6FAEFF' : t.c.secondary;
}

// ---------------------------------------------------------------------------

export function SeasonBar({
  view,
  onPress,
  onLog,
}: {
  view: PlayerView;
  onPress: () => void;
  /** Shown as an icon button at the right end (themes that keep the log up here). */
  onLog?: () => void;
}) {
  const t = useTheme();
  const s = useStyles();
  const season = currentSeason(view);
  const ev = activeEvent(view);
  const roundNo = view.phase === 'setup' ? null : view.round + 1;
  const kind = ev ? eventKind(ev) : null;
  return (
    <View style={s.seasonBar}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={tr.ui.season}
        style={s.seasonPress}
        testID="season-bar"
      >
        {season && <SeasonGlyph season={season} size={20} />}
        <Text style={s.seasonText} display={t.id === 'tabletop'}>
          {season ? tr.seasons[season] : view.phase === 'setup' ? tr.phases.setup : tr.modes.basic}
        </Text>
        {ev && kind && (
          <View
            style={[
              s.eventPill,
              t.id === 'kilim' && { borderColor: kindColor(t, kind), borderWidth: 1.5 },
              t.id === 'tabletop' && { backgroundColor: t.c.panel },
              t.id === 'night' && { backgroundColor: `${kindColor(t, kind)}33` },
            ]}
          >
            <Text style={[s.eventPillText, { color: kindColor(t, kind) }]} numberOfLines={1}>
              {tr.events[ev]}
            </Text>
          </View>
        )}
        <View style={{ flex: 1 }} />
        {roundNo !== null && <Text style={s.roundText}>{format(tr.ui.round, { n: roundNo })}</Text>}
      </Pressable>
      {onLog && (
        <IconButton label={tr.ui.log} onPress={onLog} testID="open-log">
          <Icon name="log" />
        </IconButton>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------

function Meta({ icon, n, color }: { icon: IconName; n: number | string; color: string }) {
  const s = useStyles();
  return (
    <View style={s.metaItem}>
      <Icon name={icon} size={11} color={color} strokeWidth={2.4} />
      <Text style={[s.metaText, { color }]}>{n}</Text>
    </View>
  );
}

export function Scoreboard({ view, botSeats }: { view: PlayerView; botSeats: boolean[] }) {
  const t = useTheme();
  const s = useStyles();
  return (
    <View style={s.scoreRow} testID="scoreboard">
      {view.players.map((p, seat) => {
        const active = view.current === seat && view.phase !== 'gameOver';
        const headman = view.seasonState?.event === 'headman' && view.seasonState.headman === seat;
        const name = seat === view.me ? tr.ui.you : p.name;
        const points =
          p.totalPoints !== null && p.totalPoints !== p.visiblePoints
            ? `${p.visiblePoints} (${p.totalPoints})`
            : String(p.visiblePoints);
        const label = [
          `${p.name}, ${p.visiblePoints} ${tr.ui.points}`,
          `${p.resourceCount} ${tr.ui.cards}`,
          `${p.devCardCount} ${tr.ui.devCards}`,
          `${tr.ui.longestPathShort} ${p.longestPath}`,
          `${tr.ui.shepherdDogs} ${p.playedDogs}`,
          botSeats[seat] ? 'bot' : '',
          view.awards.longestPath === seat ? tr.awards.longestPath : '',
          view.awards.strongestFold === seat ? tr.awards.strongestFold : '',
          headman ? tr.ui.headmanBadge : '',
        ]
          .filter(Boolean)
          .join(', ');
        const metaColor = t.id === 'tabletop' ? t.c.onBgSoft : t.c.inkSoft;
        const meta = (
          <View style={s.metaRow}>
            <Meta icon="hand" n={p.resourceCount} color={metaColor} />
            <Meta icon="scroll" n={p.devCardCount} color={metaColor} />
            <Meta icon="path" n={p.longestPath} color={metaColor} />
            {p.playedDogs > 0 && <Meta icon="dog" n={p.playedDogs} color={metaColor} />}
          </View>
        );
        const badges = (
          <>
            {botSeats[seat] && <Icon name="bot" size={12} color={metaColor} />}
            {view.awards.longestPath === seat && (
              <Icon name="trophy" size={12} color={t.c.accent} strokeWidth={2.4} />
            )}
            {view.awards.strongestFold === seat && (
              <Icon name="dog" size={12} color={t.c.accent} strokeWidth={2.4} />
            )}
            {headman && <Icon name="medal" size={12} color={t.c.accent} strokeWidth={2.4} />}
          </>
        );

        if (t.id === 'tabletop') {
          return (
            <View key={p.id} style={s.avatarCell} accessibilityLabel={label}>
              <View
                style={[
                  s.avatar,
                  {
                    backgroundColor: t.players[seat],
                    borderColor: active ? t.c.accent : t.c.panel,
                  },
                ]}
              >
                <Text
                  display
                  style={[s.avatarInitial, { color: seat === 2 ? t.c.ink : '#FFFFFF' }]}
                >
                  {name.slice(0, 1).toLocaleUpperCase('tr')}
                </Text>
                <View style={s.avatarScore}>
                  <Text style={s.avatarScoreText}>{points}</Text>
                </View>
              </View>
              <View style={s.nameRow}>
                <Text style={[s.avatarName, active && { color: t.c.accent }]} numberOfLines={1}>
                  {name}
                </Text>
                {badges}
              </View>
              {meta}
            </View>
          );
        }

        return (
          <View
            key={p.id}
            style={[
              s.playerChip,
              active &&
                t.id === 'kilim' && { borderColor: t.c.primary, backgroundColor: '#FFF4D6' },
              active &&
                t.id === 'night' && { borderColor: t.players[seat], backgroundColor: '#27324A' },
            ]}
            accessibilityLabel={label}
          >
            <View style={s.nameRow}>
              {t.id === 'kilim' ? (
                <Svg width={16} height={16} viewBox="-1.2 -1.2 2.4 2.4">
                  <G>
                    <HouseShape fill={t.players[seat]} stroke={t.playerStroke[seat]} />
                  </G>
                </Svg>
              ) : (
                <View style={[s.dot, { backgroundColor: t.players[seat] }]} />
              )}
              <Text style={s.playerName} numberOfLines={1}>
                {name}
              </Text>
              {badges}
            </View>
            <Text style={s.playerPoints}>
              {points} {tr.ui.points}
            </Text>
            {meta}
          </View>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------

const SHORT: Record<Resource, string> = {
  lumber: 'lumber',
  brick: 'brick',
  sheep: 'sheep',
  wheat: 'wheat',
  copper: 'copper',
};

export function Hand({ view }: { view: PlayerView }) {
  const t = useTheme();
  const s = useStyles();
  const me = view.me;
  if (me === null) return null;
  const res = view.players[me].resources!;
  const cards =
    (view.players[me].devCards?.length ?? 0) + (view.players[me].newDevCards?.length ?? 0);
  return (
    <View style={s.hand} testID="hand">
      {RESOURCES.map((r) => {
        const n = res[r];
        const label = `${tr.resources[r]} ${n}`;
        if (t.id === 'tabletop') {
          return (
            <View
              key={SHORT[r]}
              style={[s.handCard, n === 0 && s.handCardEmpty]}
              accessibilityLabel={label}
            >
              <View style={{ opacity: n ? 1 : 0.4 }}>
                <ResourceIcon resource={r} size={28} />
              </View>
              <View style={[s.handCount, n === 0 && { backgroundColor: '#6F5F42' }]}>
                <Text style={s.handCountText}>{n}</Text>
              </View>
            </View>
          );
        }
        return (
          <View
            key={SHORT[r]}
            style={[s.handTile, n === 0 && s.handTileEmpty]}
            accessibilityLabel={label}
          >
            <View style={{ opacity: n ? 1 : 0.45 }}>
              <ResourceIcon resource={r} size={t.id === 'night' ? 22 : 24} />
            </View>
            <Text style={[s.handTileText, n === 0 && { color: t.c.inkSoft }]}>{n}</Text>
          </View>
        );
      })}
      <View
        style={t.id === 'tabletop' ? [s.handCard, s.devCard] : [s.handTile, s.devTile]}
        accessibilityLabel={`${tr.ui.devCards} ${cards}`}
      >
        <Svg
          width={t.id === 'tabletop' ? 28 : 22}
          height={t.id === 'tabletop' ? 28 : 22}
          viewBox="0 0 24 24"
        >
          <CardGlyph />
        </Svg>
        {t.id === 'tabletop' ? (
          <View style={[s.handCount, cards === 0 && { backgroundColor: '#6F5F42' }]}>
            <Text style={s.handCountText}>{cards}</Text>
          </View>
        ) : (
          <Text style={[s.handTileText, { color: t.id === 'kilim' ? t.c.onSecondary : t.c.ink }]}>
            {cards}
          </Text>
        )}
      </View>
    </View>
  );
}

export function ResourceRow({
  counts,
  size = 20,
}: {
  counts: Record<Resource, number>;
  size?: number;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
      {RESOURCES.map((r) => (
        <ResourceBadge key={r} resource={r} count={counts[r]} size={size} />
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------

export function Dice({
  dice,
  seq,
  animate,
  size = 30,
}: {
  dice: [number, number] | null;
  seq: number;
  animate: boolean;
  size?: number;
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
  if (!dice) return null;
  return (
    <Animated.View
      style={[{ flexDirection: 'row', gap: 4 }, style]}
      testID="dice"
      accessibilityLabel={`${dice[0]} + ${dice[1]}`}
    >
      <DieFace value={dice[0]} size={size} />
      <DieFace value={dice[1]} size={size} color="#F6E6C8" />
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------

export interface ActionState {
  /** The big button: roll when rolling is the next step, otherwise end the turn. */
  primary: { kind: 'roll' | 'end'; disabled: boolean; onPress: () => void };
  build: { disabled: boolean; active: boolean; onPress: () => void };
  trade: { disabled: boolean; onPress: () => void };
  cards: { onPress: () => void };
  /** Only for layouts that keep the log button down here. */
  log?: () => void;
}

function PrimaryButton({ a }: { a: ActionState['primary'] }) {
  const t = useTheme();
  const s = useStyles();
  const roll = a.kind === 'roll';
  const label = roll ? tr.ui.rollDice : tr.ui.endTurn;
  const testID = roll ? 'roll' : 'end-turn';
  if (t.id === 'tabletop') {
    return (
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: a.disabled }}
        disabled={a.disabled}
        onPress={a.onPress}
        style={({ pressed }) => [
          s.ttPrimaryWrap,
          { opacity: a.disabled ? 0.45 : 1 },
          pressed && { transform: [{ translateY: 2 }] },
        ]}
      >
        <View
          style={[
            s.ttPrimary,
            roll ? null : { backgroundColor: t.c.secondary, borderBottomColor: t.c.secondaryDark },
          ]}
        >
          {roll ? (
            <>
              <View style={{ transform: [{ rotate: '-8deg' }] }}>
                <DieFace value={3} size={34} />
              </View>
              <View style={{ transform: [{ rotate: '10deg' }] }}>
                <DieFace value={5} size={34} />
              </View>
            </>
          ) : (
            <Icon name="check" size={34} color="#FFFFFF" strokeWidth={3} />
          )}
        </View>
        <Text style={[s.ttPrimaryLabel, !roll && { color: t.c.secondary }]}>{label}</Text>
      </Pressable>
    );
  }
  const night = t.id === 'night';
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: a.disabled }}
      disabled={a.disabled}
      onPress={a.onPress}
      style={({ pressed }) => [
        night ? s.nightPrimary : s.kilimPrimary,
        !roll && !night && { backgroundColor: t.c.secondary },
        { opacity: a.disabled ? 0.4 : pressed ? 0.85 : 1 },
      ]}
    >
      {night && (
        <Icon name={roll ? 'dice' : 'check'} size={24} color={t.c.onAccent} strokeWidth={2.2} />
      )}
      <Text
        style={[s.primaryLabel, { color: night ? t.c.onAccent : t.c.onPrimary }]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function SecondaryButton({
  label,
  icon,
  disabled,
  active,
  onPress,
  testID,
}: {
  label: string;
  icon: IconName;
  disabled?: boolean;
  active?: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const t = useTheme();
  const s = useStyles();
  const fg = active ? t.c.onSelected : t.c.ink;
  if (t.id === 'tabletop') {
    return (
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: !!disabled, selected: !!active }}
        disabled={disabled}
        onPress={onPress}
        style={[s.roundBtnWrap, { opacity: disabled ? 0.4 : 1 }]}
      >
        <View style={[s.roundBtn, active && { backgroundColor: t.c.selected }]}>
          <Icon name={icon} size={22} color={fg} />
        </View>
        <Text style={s.roundBtnLabel}>{label}</Text>
      </Pressable>
    );
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, selected: !!active }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.secBtn,
        active && { backgroundColor: t.c.selected, borderColor: t.c.selected },
        { opacity: disabled ? 0.4 : pressed ? 0.85 : 1 },
      ]}
    >
      {t.id === 'night' && <Icon name={icon} size={18} color={fg} />}
      <Text style={[s.secBtnText, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Bottom panel of the game screen: status, hand, last move and the action buttons. */
export function ActionPanel({
  status,
  dice,
  lastMove,
  alerts,
  hand,
  actions,
}: {
  status: React.ReactNode;
  dice: React.ReactNode;
  lastMove: string | null;
  alerts: React.ReactNode;
  hand: React.ReactNode;
  actions: ActionState;
}) {
  const t = useTheme();
  const s = useStyles();
  const last = lastMove ? (
    <View
      style={s.lastMove}
      testID="last-move"
      accessibilityLabel={`${tr.ui.lastMove}: ${lastMove}`}
    >
      <View style={s.lastDot} />
      <Text style={s.lastText} numberOfLines={1}>
        {lastMove}
      </Text>
    </View>
  ) : null;
  const build = (
    <SecondaryButton
      testID="build"
      label={tr.ui.build}
      icon="build"
      disabled={actions.build.disabled}
      active={actions.build.active}
      onPress={actions.build.onPress}
    />
  );
  const trade = (
    <SecondaryButton
      testID="trade"
      label={tr.ui.trade}
      icon="trade"
      disabled={actions.trade.disabled}
      onPress={actions.trade.onPress}
    />
  );
  const cards = (
    <SecondaryButton
      testID="cards"
      label={tr.ui.devCards}
      icon="cards"
      onPress={actions.cards.onPress}
    />
  );

  if (t.id === 'tabletop') {
    return (
      <View style={s.panel}>
        <View style={s.statusRow}>
          {dice}
          <View style={{ flex: 1 }}>{status}</View>
        </View>
        {alerts}
        {hand}
        {last}
        <View style={s.ttActions}>
          {build}
          {trade}
          <PrimaryButton a={actions.primary} />
          {cards}
          {actions.log && (
            <SecondaryButton testID="open-log" label={tr.ui.log} icon="log" onPress={actions.log} />
          )}
        </View>
      </View>
    );
  }
  if (t.id === 'night') {
    return (
      <View style={s.panel}>
        <View style={s.statusRow}>
          {dice}
          <View style={{ flex: 1 }}>{status}</View>
          <PrimaryButton a={actions.primary} />
        </View>
        {alerts}
        {hand}
        {last}
        <View style={s.actions}>
          {build}
          {trade}
          {cards}
        </View>
      </View>
    );
  }
  return (
    <View style={s.panel}>
      {last}
      <View style={s.statusRow}>
        {dice}
        <View style={{ flex: 1 }}>{status}</View>
      </View>
      {alerts}
      {hand}
      <View style={s.actions}>
        {build}
        {trade}
        {cards}
        <PrimaryButton a={actions.primary} />
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------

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
  const t = useTheme();
  const s = useStyles();
  useEffect(() => {
    const timer = setTimeout(onClose, 4500);
    return () => clearTimeout(timer);
  }, [onClose]);
  const kind = event ? eventKind(event) : null;
  return (
    <Animated.View
      entering={FadeInDown.duration(400)}
      exiting={FadeOutUp.duration(300)}
      style={s.bannerWrap}
      testID="event-banner"
    >
      <Pressable
        onPress={onClose}
        style={[s.banner, kind && { borderColor: kindColor(t, kind) }]}
        accessibilityRole="alert"
      >
        <View style={s.nameRow}>
          <SeasonGlyph season={season} size={30} />
          <Text style={s.bannerSeason} display>
            {tr.seasons[season]}
          </Text>
        </View>
        <Text style={s.bannerEffect}>{tr.seasonEffects[season]}</Text>
        {event ? (
          <>
            <Text style={[s.bannerKind, { color: kindColor(t, kind!) }]}>
              {tr.eventKinds[kind!]}
            </Text>
            <Text style={s.bannerEvent} display>
              {tr.events[event]}
            </Text>
            <Text style={s.bannerDesc}>{tr.eventDescriptions[event]}</Text>
          </>
        ) : (
          <Text style={s.bannerDesc}>{tr.ui.noEvent}</Text>
        )}
      </Pressable>
    </Animated.View>
  );
}

export function GameLog({ log }: { log: LogEntry[] }) {
  const s = useStyles();
  const [ref, setRef] = useState<React.ComponentRef<typeof ScrollView> | null>(null);
  useEffect(() => {
    ref?.scrollToEnd({ animated: false });
  }, [log.length, ref]);
  return (
    <ScrollView ref={setRef} style={{ maxHeight: 420 }} testID="game-log">
      {log.map((l) => (
        <Text key={l.id} style={s.logLine}>
          • {l.text}
        </Text>
      ))}
    </ScrollView>
  );
}

export function SeasonInfo({ view }: { view: PlayerView }) {
  const t = useTheme();
  const s = useStyles();
  const season = currentSeason(view);
  const ev = activeEvent(view);
  return (
    <View style={{ gap: 8 }}>
      {season ? (
        <>
          <View style={s.nameRow}>
            <SeasonGlyph season={season} size={22} />
            <Text style={s.infoTitle}>{tr.seasons[season]}</Text>
          </View>
          <Text style={s.infoBody}>{tr.seasonEffects[season]}</Text>
        </>
      ) : (
        <Text style={s.infoBody}>{tr.modeDescriptions[view.mode]}</Text>
      )}
      {ev && (
        <>
          <Text style={[s.infoTitle, { color: kindColor(t, eventKind(ev)) }]}>{tr.events[ev]}</Text>
          <Text style={s.infoBody}>{tr.eventDescriptions[ev]}</Text>
        </>
      )}
      {ev === 'imece' && view.me !== null && (
        <Text style={s.infoBody}>
          {format(tr.ui.imeceProgress, { n: view.seasonState!.imece[view.me] })}
        </Text>
      )}
      {view.fountains.length > 0 && (
        <View style={s.nameRow}>
          <Icon name="fountain" size={18} color={t.c.inkSoft} />
          <Text style={s.infoBody}>
            {tr.ui.fountain}:{' '}
            {view.fountains.map((f) => tr.terrains[view.hexes[f.hex].terrain]).join(', ')}
          </Text>
        </View>
      )}
      <Text style={s.infoTitle}>{tr.ui.bank}</Text>
      <ResourceRow counts={view.bank} />
    </View>
  );
}

// ---------------------------------------------------------------------------

const useStyles = makeStyles((t) => {
  const { c } = t;
  const kilim = t.id === 'kilim';
  const tabletop = t.id === 'tabletop';
  const night = t.id === 'night';
  return {
    seasonBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 6,
      backgroundColor: tabletop ? 'transparent' : night ? c.bg : c.bg,
      minHeight: 52,
    },
    seasonPress: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
    seasonText: {
      fontSize: tabletop ? 22 : 17,
      fontWeight: '700',
      color: tabletop ? c.title : c.ink,
    },
    roundText: { fontSize: 14, color: tabletop ? c.onBgSoft : c.inkSoft, fontWeight: '600' },
    eventPill: {
      borderRadius: tabletop ? 6 : 999,
      paddingHorizontal: 10,
      paddingVertical: 3,
      flexShrink: 1,
    },
    eventPillText: { fontWeight: '700', fontSize: 13 },
    scoreRow: { flexDirection: 'row', gap: 6, paddingHorizontal: 10, paddingBottom: 8 },
    playerChip: {
      flex: 1,
      minWidth: 0,
      gap: 1,
      borderWidth: night ? 1 : 2,
      borderColor: night ? c.line : '#D9C4A3',
      borderRadius: night ? 12 : 10,
      paddingHorizontal: 6,
      paddingVertical: 5,
      backgroundColor: night ? c.panel : c.panel,
    },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4, minWidth: 0 },
    dot: { width: 9, height: 9, borderRadius: 5 },
    playerName: { flexShrink: 1, fontSize: 12.5, fontWeight: '600', color: c.ink },
    playerPoints: { fontSize: 12.5, fontWeight: '700', color: kilim ? c.primary : c.accent },
    metaRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 6, rowGap: 0 },
    metaItem: { flexDirection: 'row', alignItems: 'center', gap: 2 },
    metaText: { fontSize: 11, color: c.inkSoft },
    avatarCell: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2 },
    avatar: {
      width: 46,
      height: 46,
      borderRadius: 23,
      borderWidth: 3,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#000',
      shadowOpacity: 0.35,
      shadowRadius: 0,
      shadowOffset: { width: 0, height: 3 },
      elevation: 3,
    },
    avatarInitial: { fontSize: 19 },
    avatarScore: {
      position: 'absolute',
      right: -8,
      bottom: -5,
      minWidth: 22,
      height: 22,
      paddingHorizontal: 4,
      borderRadius: 11,
      backgroundColor: c.panel,
      borderWidth: 1.5,
      borderColor: c.ink,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarScoreText: { fontSize: 11, fontWeight: '800', color: c.ink },
    avatarName: { flexShrink: 1, fontSize: 12, fontWeight: '700', color: c.title },
    hand: { flexDirection: 'row', gap: tabletop ? 0 : 5, justifyContent: 'space-between' },
    handTile: {
      flex: 1,
      flexDirection: night ? 'row' : 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: night ? 4 : 1,
      minHeight: 44,
      paddingVertical: night ? 0 : 4,
      borderRadius: night ? 12 : 8,
      borderWidth: night ? 1 : 1.5,
      borderColor: night ? c.line : c.ink,
      backgroundColor: night ? c.surface : c.surface,
    },
    handTileEmpty: {
      backgroundColor: night ? c.panel : '#EFE3CF',
      borderColor: night ? c.line : '#CDB794',
    },
    devTile: {
      backgroundColor: night ? 'rgba(176,124,255,0.18)' : c.secondary,
      borderColor: night ? '#4B3D73' : c.secondary,
    },
    handTileText: { fontSize: 15, fontWeight: '700', color: c.ink },
    handCard: {
      width: 46,
      height: 58,
      borderRadius: 6,
      backgroundColor: c.surface,
      borderWidth: 1.5,
      borderColor: '#B89D6E',
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#2E1E12',
      shadowOpacity: 0.25,
      shadowRadius: 0,
      shadowOffset: { width: 0, height: 2 },
      elevation: 2,
      marginTop: 8,
    },
    handCardEmpty: { backgroundColor: '#EADCC0', borderColor: '#D2BF9C' },
    devCard: { backgroundColor: '#2F4E73', borderColor: '#1D3350' },
    handCount: {
      position: 'absolute',
      top: -9,
      right: -8,
      minWidth: 22,
      height: 22,
      paddingHorizontal: 4,
      borderRadius: 11,
      backgroundColor: c.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    handCountText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
    panel: {
      gap: 10,
      paddingHorizontal: 12,
      paddingTop: tabletop ? 14 : 10,
      paddingBottom: 10,
      backgroundColor: c.panel,
      ...(tabletop
        ? {
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
            shadowColor: '#000',
            shadowOpacity: 0.3,
            shadowRadius: 0,
            shadowOffset: { width: 0, height: -4 },
            elevation: 6,
          }
        : night
          ? {
              marginHorizontal: 8,
              marginBottom: 8,
              borderRadius: 22,
              borderWidth: 1,
              borderColor: c.line,
            }
          : { borderTopWidth: 2, borderTopColor: c.line }),
    },
    statusRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
    status: {
      fontSize: tabletop ? 18 : 17,
      fontWeight: '700',
      color: c.ink,
    },
    statusSub: { fontSize: 13, color: c.inkSoft },
    timer: { fontSize: 14, fontWeight: '700', color: c.primary },
    lastMove: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: tabletop ? 2 : 10,
      paddingVertical: tabletop ? 0 : 7,
      borderRadius: night ? 12 : 8,
      backgroundColor: tabletop ? 'transparent' : night ? '#172033' : '#EFE3CF',
    },
    lastDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: night ? '#4C9AFF' : c.secondary,
    },
    lastText: {
      flex: 1,
      fontSize: 13,
      color: night ? c.inkSoft : '#5A4334',
      fontWeight: tabletop ? '700' : '400',
    },
    actions: { flexDirection: 'row', gap: 6 },
    secBtn: {
      flex: 1,
      minHeight: 50,
      borderRadius: night ? 14 : 12,
      borderWidth: night ? 1 : 2,
      borderColor: night ? c.line : c.ink,
      backgroundColor: night ? c.surface : c.surface,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: 6,
      paddingHorizontal: 4,
    },
    secBtnText: { fontSize: 15, fontWeight: '600' },
    kilimPrimary: {
      flex: 1.5,
      minHeight: 50,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: c.ink,
      backgroundColor: c.primary,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 6,
    },
    nightPrimary: {
      minHeight: 56,
      borderRadius: 18,
      backgroundColor: c.accent,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingHorizontal: 16,
      borderWidth: 5,
      borderColor: 'rgba(242,181,68,0.22)',
    },
    primaryLabel: { fontSize: 16, fontWeight: '700' },
    ttActions: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
    roundBtnWrap: { alignItems: 'center', gap: 4, minWidth: 50 },
    roundBtn: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: c.surface,
      borderWidth: 1.5,
      borderColor: '#B89D6E',
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#2E1E12',
      shadowOpacity: 0.25,
      shadowRadius: 0,
      shadowOffset: { width: 0, height: 3 },
      elevation: 3,
    },
    roundBtnLabel: { fontSize: 12, fontWeight: '700', color: c.ink },
    ttPrimaryWrap: { alignItems: 'center', gap: 4 },
    ttPrimary: {
      flexDirection: 'row',
      gap: 4,
      paddingHorizontal: 12,
      paddingVertical: 8,
      minWidth: 104,
      minHeight: 58,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 16,
      backgroundColor: c.primary,
      borderBottomWidth: 4,
      borderBottomColor: c.primaryDark,
    },
    ttPrimaryLabel: { fontSize: 14, fontWeight: '800', color: c.primary },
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
      backgroundColor: c.panel,
      borderWidth: night ? 2 : 4,
      borderColor: c.accent,
      borderRadius: t.radius + 6,
      padding: 16,
      alignItems: 'center',
      gap: 4,
      shadowColor: '#000',
      shadowOpacity: 0.3,
      shadowRadius: 10,
      elevation: 6,
    },
    bannerSeason: { fontSize: 26, color: kilim ? c.primary : c.ink },
    bannerEffect: { fontSize: 14, color: c.inkSoft, textAlign: 'center' },
    bannerKind: { fontSize: 13, fontWeight: '800', marginTop: 8, textTransform: 'uppercase' },
    bannerEvent: { fontSize: 22, color: c.ink },
    bannerDesc: { fontSize: 15, color: c.ink, textAlign: 'center' },
    logLine: { fontSize: 14, color: c.ink, paddingVertical: 2 },
    infoTitle: { fontSize: 17, fontWeight: '800', color: c.ink },
    infoBody: { fontSize: 15, color: c.ink, lineHeight: 21, flexShrink: 1 },
  };
});

export const useHudStyles = useStyles;
