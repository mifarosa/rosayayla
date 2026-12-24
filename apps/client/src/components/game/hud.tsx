// Heads-up display pieces: season bar, scoreboard, hand, dice, action panel and event banner.
// Each piece follows the active theme. Laid out for one-handed portrait play on phones.

import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  FadeOut,
  FadeOutUp,
  ZoomIn,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { G, Line } from 'react-native-svg';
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
  DairyShape,
  DieFace,
  HouseShape,
  Icon,
  MansionShape,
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

/** One compact chip per player: who it is, points toward the goal, cards in hand. */
export function Scoreboard({ view, botSeats }: { view: PlayerView; botSeats: boolean[] }) {
  const t = useTheme();
  const s = useStyles();
  const goal = view.config.winPoints;
  return (
    <View style={s.scoreRow} testID="scoreboard">
      {view.players.map((p, seat) => {
        const active = view.current === seat && view.phase !== 'gameOver';
        const headman = view.seasonState?.event === 'headman' && view.seasonState.headman === seat;
        const name = seat === view.me ? tr.ui.you : p.name;
        const points =
          p.totalPoints !== null && p.totalPoints !== p.visiblePoints
            ? p.totalPoints
            : p.visiblePoints;
        const label = [
          `${p.name}, ${points}/${goal} ${tr.ui.points}`,
          `${p.resourceCount} ${tr.ui.cards}`,
          `${p.devCardCount} ${tr.ui.devCards}`,
          `${tr.ui.longestPathShort} ${p.longestPath}`,
          botSeats[seat] ? 'bot' : '',
          view.awards.longestPath === seat ? tr.awards.longestPath : '',
          view.awards.strongestFold === seat ? tr.awards.strongestFold : '',
          headman ? tr.ui.headmanBadge : '',
          active ? tr.ui.currentTurn : '',
        ]
          .filter(Boolean)
          .join(', ');
        return (
          <View
            key={p.id}
            testID={`player-${seat}`}
            style={[
              s.playerChip,
              active && {
                borderColor: seat === 2 ? t.c.accent : t.players[seat],
                borderWidth: 2.5,
              },
            ]}
            accessibilityLabel={label}
          >
            <View
              style={[
                s.avatar,
                { backgroundColor: t.players[seat], borderColor: t.playerStroke[seat] },
              ]}
            >
              <Text style={[s.avatarInitial, { color: seat === 2 ? '#2E1E12' : '#FFFFFF' }]}>
                {name.slice(0, 1).toLocaleUpperCase('tr')}
              </Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.playerName} numberOfLines={1}>
                {name}
              </Text>
              <View style={s.pointsRow}>
                <Text style={s.points}>{points}</Text>
                <Text style={s.goal}>/{goal}</Text>
                <View style={{ flex: 1 }} />
                <Icon name="hand" size={11} color={t.c.inkSoft} strokeWidth={2.4} />
                <Text style={s.metaText}>{p.resourceCount}</Text>
              </View>
            </View>
            <View style={s.badges}>
              {botSeats[seat] && <Icon name="bot" size={11} color={t.c.inkSoft} />}
              {view.awards.longestPath === seat && (
                <Icon name="path" size={11} color={t.c.accent} strokeWidth={2.8} />
              )}
              {view.awards.strongestFold === seat && (
                <Icon name="dog" size={11} color={t.c.accent} strokeWidth={2.6} />
              )}
              {headman && <Icon name="medal" size={11} color={t.c.accent} strokeWidth={2.6} />}
            </View>
          </View>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------

export type Deltas = Partial<Record<Resource, number>>;

/** The player's resources. `deltas` shows a short "+2" / "−1" after production or trades. */
export function Hand({ view, deltas }: { view: PlayerView; deltas?: Deltas | null }) {
  const t = useTheme();
  const s = useStyles();
  const me = view.me;
  if (me === null) return null;
  const res = view.players[me].resources!;
  return (
    <View style={s.hand} testID="hand">
      {RESOURCES.map((r) => {
        const n = res[r];
        const d = deltas?.[r] ?? 0;
        return (
          <View
            key={r}
            testID={`hand-${r}`}
            style={[s.handTile, n === 0 && s.handTileEmpty, d > 0 && s.handTileGain]}
            accessibilityLabel={`${tr.resources[r]} ${n}`}
          >
            <View style={{ opacity: n ? 1 : 0.4 }}>
              <ResourceIcon resource={r} size={26} />
            </View>
            <Text style={[s.handTileText, n === 0 && { color: t.c.inkSoft }]}>{n}</Text>
            {d !== 0 && (
              <Animated.View
                entering={ZoomIn.duration(250)}
                exiting={FadeOut.duration(300)}
                style={[s.delta, { backgroundColor: d > 0 ? t.c.ok : t.c.danger }]}
                pointerEvents="none"
              >
                <Text style={s.deltaText}>{d > 0 ? `+${d}` : `−${-d}`}</Text>
              </Animated.View>
            )}
          </View>
        );
      })}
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
  size = 34,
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
      style={[{ flexDirection: 'row', gap: 4, alignItems: 'center' }, style]}
      testID="dice"
      accessibilityLabel={`${dice[0]} + ${dice[1]} = ${dice[0] + dice[1]}`}
    >
      <DieFace value={dice[0]} size={size} />
      <DieFace value={dice[1]} size={size} color="#F6E6C8" />
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------

export type BuildKey = 'path' | 'house' | 'mansion' | 'dairy';

export interface BuildOption {
  key: BuildKey;
  enabled: boolean;
  cost: Record<Resource, number>;
}

export interface PrimaryAction {
  kind: 'roll' | 'end';
  disabled: boolean;
  onPress: () => void;
}

/** Big button in the thumb zone. Rolling pulses gently so the next step is obvious. */
function PrimaryButton({ a, animate }: { a: PrimaryAction; animate: boolean }) {
  const t = useTheme();
  const s = useStyles();
  const roll = a.kind === 'roll';
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (roll && animate && !a.disabled) {
      pulse.value = withRepeat(
        withSequence(withTiming(1.06, { duration: 550 }), withTiming(1, { duration: 550 })),
        -1,
      );
    } else {
      cancelAnimation(pulse);
      pulse.value = 1;
    }
  }, [roll, animate, a.disabled]);
  // The halo behind the button breathes; the button itself stays still so it is easy to hit.
  const pulseStyle = useAnimatedStyle(() => ({
    opacity: (pulse.value - 1) * 9,
    transform: [{ scaleX: 1 + (pulse.value - 1) * 1.6 }, { scaleY: 1 + (pulse.value - 1) * 3.2 }],
  }));
  const label = roll ? tr.ui.rollDice : tr.ui.endTurn;
  const bg = roll ? t.c.primary : t.c.secondary;
  const fg = roll ? t.c.onPrimary : t.c.onSecondary;
  const night = t.id === 'night';
  return (
    <View>
      <Animated.View
        pointerEvents="none"
        style={[s.halo, { backgroundColor: night ? t.c.accent : t.c.primary }, pulseStyle]}
      />
      <Pressable
        testID={roll ? 'roll' : 'end-turn'}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: a.disabled }}
        disabled={a.disabled}
        onPress={a.onPress}
        style={({ pressed }) => [
          s.primary,
          { backgroundColor: night && roll ? t.c.accent : bg, opacity: a.disabled ? 0.4 : 1 },
          t.id === 'tabletop' && {
            borderBottomWidth: pressed ? 2 : 4,
            borderBottomColor: roll ? t.c.primaryDark : t.c.secondaryDark,
            transform: [{ translateY: pressed ? 2 : 0 }],
          },
          t.id === 'kilim' && { borderWidth: 2, borderColor: t.c.ink },
          pressed && t.id !== 'tabletop' && { opacity: 0.85 },
        ]}
      >
        <Icon
          name={roll ? 'dice' : 'check'}
          size={20}
          color={night && roll ? t.c.onAccent : fg}
          strokeWidth={2.4}
        />
        <Text style={[s.primaryLabel, { color: night && roll ? t.c.onAccent : fg }]}>{label}</Text>
      </Pressable>
    </View>
  );
}

const PIECE: Record<BuildKey, (p: { fill: string; stroke: string }) => React.ReactElement> = {
  path: ({ fill, stroke }) => (
    <G>
      <Line
        x1={-0.9}
        y1={0.7}
        x2={0.9}
        y2={-0.7}
        stroke={stroke}
        strokeWidth={0.62}
        strokeLinecap="round"
      />
      <Line
        x1={-0.9}
        y1={0.7}
        x2={0.9}
        y2={-0.7}
        stroke={fill}
        strokeWidth={0.36}
        strokeLinecap="round"
      />
    </G>
  ),
  house: (p) => <HouseShape {...p} />,
  mansion: (p) => <MansionShape {...p} />,
  dairy: (p) => <DairyShape {...p} />,
};

/** A build tile: the piece in the player's color and what it costs. One tap starts placing. */
function BuildButton({
  opt,
  seat,
  active,
  onPress,
}: {
  opt: BuildOption;
  seat: number;
  active: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  const s = useStyles();
  const Piece = PIECE[opt.key];
  const cost = RESOURCES.filter((r) => opt.cost[r] > 0);
  return (
    <Pressable
      testID={`build-${opt.key}`}
      accessibilityRole="button"
      accessibilityLabel={`${tr.pieces[opt.key]}: ${cost
        .map((r) => `${opt.cost[r]} ${tr.resources[r]}`)
        .join(', ')}`}
      accessibilityState={{ disabled: !opt.enabled, selected: active }}
      disabled={!opt.enabled && !active}
      onPress={onPress}
      style={({ pressed }) => [
        s.tool,
        active && { backgroundColor: t.c.selected, borderColor: t.c.selected },
        { opacity: !opt.enabled && !active ? 0.38 : pressed ? 0.8 : 1 },
      ]}
    >
      <Svg width={26} height={24} viewBox="-1.3 -1.25 2.6 2.4">
        <Piece fill={t.players[seat]} stroke={t.playerStroke[seat]} />
      </Svg>
      <View style={s.costRow}>
        {cost.map((r) => (
          <View key={r} style={s.costItem}>
            <ResourceIcon resource={r} size={11} />
            {opt.cost[r] > 1 && (
              <Text style={[s.costN, active && { color: t.c.onSelected }]}>{opt.cost[r]}</Text>
            )}
          </View>
        ))}
      </View>
    </Pressable>
  );
}

function ToolButton({
  label,
  icon,
  disabled,
  badge,
  onPress,
  testID,
}: {
  label: string;
  icon: IconName;
  disabled?: boolean;
  badge?: number;
  onPress: () => void;
  testID: string;
}) {
  const t = useTheme();
  const s = useStyles();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label} (${badge})` : label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [s.tool, { opacity: disabled ? 0.38 : pressed ? 0.8 : 1 }]}
    >
      <Icon name={icon} size={20} color={t.c.ink} />
      <Text style={s.toolLabel} numberOfLines={1}>
        {label}
      </Text>
      {!!badge && (
        <View style={s.toolBadge}>
          <Text style={s.toolBadgeText}>{badge}</Text>
        </View>
      )}
    </Pressable>
  );
}

/**
 * Bottom panel of the game screen, laid out for one-handed portrait play:
 * status and the main button on top, the hand in the middle, the tools at the bottom.
 */
export function ActionPanel({
  status,
  statusColor,
  dice,
  alerts,
  hand,
  primary,
  animate,
  seat,
  builds,
  mode,
  onBuild,
  trade,
  cards,
}: {
  status: React.ReactNode;
  statusColor: string | null;
  dice: React.ReactNode;
  alerts: React.ReactNode;
  hand: React.ReactNode;
  primary: PrimaryAction | null;
  animate: boolean;
  seat: number;
  builds: BuildOption[];
  mode: string | null;
  onBuild: (key: BuildKey) => void;
  trade: { disabled: boolean; onPress: () => void };
  cards: { count: number; onPress: () => void };
}) {
  const s = useStyles();
  return (
    <View style={s.panel}>
      <View style={s.statusRow}>
        {statusColor && <View style={[s.turnDot, { backgroundColor: statusColor }]} />}
        {dice}
        <View style={{ flex: 1 }}>{status}</View>
        {primary && <PrimaryButton a={primary} animate={animate} />}
      </View>
      {alerts}
      {hand}
      <View style={s.tools}>
        {builds.map((b) => (
          <BuildButton
            key={b.key}
            opt={b}
            seat={seat}
            active={mode === b.key}
            onPress={() => onBuild(b.key)}
          />
        ))}
        <View style={s.toolGap} />
        <ToolButton
          testID="trade"
          label={tr.ui.trade}
          icon="trade"
          disabled={trade.disabled}
          onPress={trade.onPress}
        />
        <ToolButton
          testID="cards"
          label={tr.ui.devCards}
          icon="cards"
          badge={cards.count}
          onPress={cards.onPress}
        />
      </View>
    </View>
  );
}

/** Short-lived note about the latest move, floating over the bottom of the board. */
export function MoveToast({ entry }: { entry: LogEntry | null }) {
  const s = useStyles();
  const [shown, setShown] = useState<LogEntry | null>(null);
  useEffect(() => {
    if (!entry) return;
    setShown(entry);
    const timer = setTimeout(() => setShown(null), 3200);
    return () => clearTimeout(timer);
  }, [entry?.id]);
  if (!shown) return null;
  return (
    <View style={s.toastWrap} pointerEvents="none">
      <Animated.View
        key={shown.id}
        entering={FadeInDown.duration(250)}
        exiting={FadeOut.duration(250)}
        style={s.toast}
        testID="last-move"
      >
        <Text style={s.toastText} numberOfLines={2}>
          {shown.text}
        </Text>
      </Animated.View>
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
  const raised = tabletop
    ? {
        shadowColor: '#2E1E12',
        shadowOpacity: 0.25,
        shadowRadius: 0,
        shadowOffset: { width: 0, height: 2 },
        elevation: 2,
      }
    : {};
  return {
    seasonBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 2,
      minHeight: 48,
    },
    seasonPress: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
    seasonText: {
      fontSize: tabletop ? 20 : 17,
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

    // Scoreboard
    scoreRow: { flexDirection: 'row', gap: 5, paddingHorizontal: 8, paddingBottom: 6 },
    playerChip: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      minHeight: 48,
      paddingLeft: 5,
      paddingRight: 4,
      paddingVertical: 4,
      borderRadius: night ? 12 : 10,
      borderWidth: night ? 1 : kilim ? 2 : 0,
      borderColor: night ? c.line : '#D9C4A3',
      backgroundColor: c.panel,
      ...raised,
    },
    avatar: {
      width: 24,
      height: 24,
      borderRadius: 12,
      borderWidth: 1.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarInitial: { fontSize: 12, fontWeight: '800' },
    playerName: { fontSize: 12, fontWeight: '600', color: c.ink },
    pointsRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
    points: { fontSize: 17, lineHeight: 20, fontWeight: '800', color: kilim ? c.primary : c.ink },
    goal: { fontSize: 11, color: c.inkSoft, marginRight: 2 },
    metaText: { fontSize: 11, color: c.inkSoft, fontWeight: '600' },
    badges: { position: 'absolute', top: 2, right: 3, flexDirection: 'row', gap: 1 },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4, minWidth: 0 },

    // Hand
    hand: { flexDirection: 'row', gap: 6 },
    handTile: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      minHeight: 46,
      borderRadius: night ? 12 : 10,
      borderWidth: night ? 1 : 1.5,
      borderColor: night ? c.line : tabletop ? '#B89D6E' : c.ink,
      backgroundColor: c.surface,
      ...raised,
    },
    handTileEmpty: {
      backgroundColor: night ? c.panel : '#EFE3CF',
      borderColor: night ? c.line : '#D2BF9C',
    },
    handTileGain: { borderColor: c.ok, borderWidth: 2 },
    handTileText: { fontSize: 17, fontWeight: '800', color: c.ink },
    delta: {
      position: 'absolute',
      top: -10,
      right: -4,
      minWidth: 24,
      height: 20,
      paddingHorizontal: 5,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    deltaText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },

    // Panel
    panel: {
      gap: 8,
      paddingHorizontal: 10,
      paddingTop: 8,
      paddingBottom: 8,
      backgroundColor: c.panel,
      ...(tabletop
        ? {
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            shadowColor: '#000',
            shadowOpacity: 0.3,
            shadowRadius: 0,
            shadowOffset: { width: 0, height: -3 },
            elevation: 6,
          }
        : night
          ? {
              marginHorizontal: 6,
              marginBottom: 6,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: c.line,
            }
          : { borderTopWidth: 2, borderTopColor: c.line }),
    },
    statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
    turnDot: { width: 10, height: 10, borderRadius: 5 },
    status: { fontSize: 16, fontWeight: '700', color: c.ink },
    statusSub: { fontSize: 13, color: c.inkSoft },
    timer: { fontSize: 13, fontWeight: '700', color: c.primary },
    primary: {
      minHeight: 48,
      minWidth: 118,
      paddingHorizontal: 16,
      borderRadius: night ? 16 : t.radius,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    primaryLabel: { fontSize: 16, fontWeight: '800' },
    halo: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: 0,
      bottom: 0,
      borderRadius: night ? 16 : t.radius,
    },
    tools: { flexDirection: 'row', gap: 5, alignItems: 'stretch' },
    toolGap: { width: 3 },
    tool: {
      flex: 1,
      minHeight: 54,
      paddingVertical: 4,
      borderRadius: night ? 12 : 10,
      borderWidth: night ? 1 : tabletop ? 1.5 : 2,
      borderColor: night ? c.line : tabletop ? '#B89D6E' : c.ink,
      backgroundColor: c.surface,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 3,
      ...raised,
    },
    toolLabel: { fontSize: 11, fontWeight: '700', color: c.ink },
    toolBadge: {
      position: 'absolute',
      top: -7,
      right: -5,
      minWidth: 20,
      height: 20,
      paddingHorizontal: 4,
      borderRadius: 10,
      backgroundColor: c.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    toolBadgeText: { fontSize: 11, fontWeight: '800', color: c.onPrimary },
    costRow: { flexDirection: 'row', gap: 1, alignItems: 'center' },
    costItem: { flexDirection: 'row', alignItems: 'center' },
    costN: { fontSize: 10, fontWeight: '800', color: c.inkSoft, marginLeft: -1 },
    // Leaves the right edge free for the zoom buttons.
    toastWrap: { position: 'absolute', left: 8, right: 64, bottom: 10, alignItems: 'center' },
    toast: {
      maxWidth: '82%',
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 14,
      backgroundColor: 'rgba(20,16,12,0.82)',
    },
    toastText: { fontSize: 13, color: '#FFFDF5', textAlign: 'center', fontWeight: '600' },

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
