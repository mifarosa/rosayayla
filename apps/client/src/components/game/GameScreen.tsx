// The in-game screen. Works with any GameController (local bots or online).

import React, { useEffect, useMemo, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  activePendingFor,
  format,
  getLegalActions,
  tr,
  type Action,
  type EventCardType,
  type Season,
} from '@rosayayla/game-core';
import { Board, type BoardTargets } from '../Board';
import { Backdrop, Button, Sheet } from '../ui';
import { Text } from '../Text';
import { makeStyles } from '../../theme';
import type { GameController } from '../../game/controller';
import { producingHexes } from '../../game/logText';
import { useSettings } from '../../game/settings';
import type { Target } from '../../game/geometry';
import {
  BuildSheet,
  DevCardsSheet,
  DiscardSheet,
  IncomingOfferSheet,
  PickSheet,
  TradeSheet,
  VictimSheet,
  type BuildMode,
} from './dialogs';
import {
  ActionPanel,
  Dice,
  EventBanner,
  GameLog,
  Hand,
  Scoreboard,
  SeasonBar,
  SeasonInfo,
  useHudStyles,
} from './hud';

type Mode = BuildMode | 'dog' | null;
type SheetKind = 'build' | 'trade' | 'cards' | 'log' | 'season' | null;

const EMPTY: BoardTargets = { vertices: [], edges: [], hexes: [] };

export function GameScreen({ ctrl, header }: { ctrl: GameController; header?: React.ReactNode }) {
  const { view, me } = ctrl;
  const [mode, setMode] = useState<Mode>(null);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [victims, setVictims] = useState<Action[] | null>(null);
  const [banner, setBanner] = useState<{
    season: Season;
    event: EventCardType | null;
    key: number;
  } | null>(null);
  const [flash, setFlash] = useState<number[]>([]);
  const animations = useSettings((s) => s.animations);
  const { width, height } = useWindowDimensions();
  const wide = width >= 900;
  const s = useStyles();
  const hud = useHudStyles();

  const legal = useMemo(() => (view ? getLegalActions(view, me) : []), [view, me]);

  // React to new events: season banner, producing hex highlight.
  useEffect(() => {
    if (!view) return;
    const started = ctrl.lastEvents.find((e) => e.type === 'seasonStarted');
    if (started && started.type === 'seasonStarted') {
      setBanner({ season: started.season, event: started.event, key: ctrl.eventSeq });
    }
    const hexes = producingHexes(view, ctrl.lastEvents);
    if (hexes.length) {
      setFlash(hexes);
      const t = setTimeout(() => setFlash([]), 1500);
      return () => clearTimeout(t);
    }
  }, [ctrl.eventSeq]);

  // Leave a build mode when it is no longer possible.
  useEffect(() => {
    if (!mode) return;
    const type = {
      path: 'buildPath',
      house: 'buildHouse',
      mansion: 'upgradeMansion',
      dairy: 'upgradeDairy',
      dog: 'playDevCard',
    }[mode];
    if (!legal.some((a) => a.type === type)) setMode(null);
  }, [legal, mode]);

  if (!view || view.me === null) {
    return (
      <View style={[s.fill, { alignItems: 'center', justifyContent: 'center' }]}>
        <Text>{tr.ui.loading}</Text>
      </View>
    );
  }

  const meSeat = view.me;
  const pending = activePendingFor(view, meSeat);
  const myTurn = view.current === meSeat;
  const inSetup = view.phase === 'setup';

  // Board targets depend on the situation.
  let targets = EMPTY;
  let targetActions: Action[] = [];
  if (pending?.kind === 'moveWolf' || pending?.kind === 'placeFountain') {
    targetActions = legal;
  } else if (inSetup) {
    targetActions = legal;
  } else if (mode && !view.tradeOffer) {
    targetActions = legal.filter((a) =>
      mode === 'path'
        ? a.type === 'buildPath'
        : mode === 'house'
          ? a.type === 'buildHouse'
          : mode === 'mansion'
            ? a.type === 'upgradeMansion'
            : mode === 'dairy'
              ? a.type === 'upgradeDairy'
              : a.type === 'playDevCard' && a.play.card === 'shepherdDog',
    );
  }
  if (targetActions.length) {
    const v = new Set<number>();
    const e = new Set<number>();
    const h = new Set<number>();
    for (const a of targetActions) {
      if (a.type === 'buildHouse' || a.type === 'upgradeMansion' || a.type === 'upgradeDairy')
        v.add(a.vertex);
      else if (a.type === 'buildPath') e.add(a.edge);
      else if (a.type === 'moveWolf' || a.type === 'placeFountain') h.add(a.hex);
      else if (a.type === 'playDevCard' && a.play.card === 'shepherdDog') h.add(a.play.hex);
    }
    targets = { vertices: [...v], edges: [...e], hexes: [...h] };
  }

  const onTarget = (t: Target) => {
    const matches = targetActions.filter((a) => {
      if (t.kind === 'vertex') return 'vertex' in a && a.vertex === t.id;
      if (t.kind === 'edge') return a.type === 'buildPath' && a.edge === t.id;
      if (a.type === 'moveWolf' || a.type === 'placeFountain') return a.hex === t.id;
      return a.type === 'playDevCard' && a.play.card === 'shepherdDog' && a.play.hex === t.id;
    });
    if (matches.length === 0) return;
    if (matches.length > 1) {
      setVictims(matches);
      return;
    }
    ctrl.dispatch(matches[0]);
    if (mode && mode !== 'path') setMode(null);
  };

  const has = (t: Action['type']) => legal.some((a) => a.type === t);
  const statusText = (() => {
    if (view.phase === 'gameOver') return tr.ui.gameOverTitle;
    if (pending?.kind === 'moveWolf') return tr.ui.selectHex;
    if (pending?.kind === 'placeFountain') return `${tr.ui.fountain}: ${tr.ui.selectHex}`;
    if (view.pending.length) {
      const p = view.pending[0];
      const name = view.players[p.seat].name;
      return format(tr.pending[p.kind], { name, count: 'count' in p ? p.count : '' });
    }
    if (inSetup) {
      if (!myTurn) return format(tr.ui.waitingFor, { name: view.players[view.current].name });
      return view.setup?.expect === 'house' ? tr.ui.placeHouse : tr.ui.placePath;
    }
    if (mode) return `${tr.pieces[mode === 'dog' ? 'devCard' : mode]} · ${tr.ui.choosePlacement}`;
    if (myTurn) return tr.ui.yourTurn;
    return format(tr.ui.waitingFor, { name: view.players[view.current].name });
  })();

  const freePaths = view.players[meSeat].freePathsTurn + view.players[meSeat].freePathsSeason;
  const turnSecondsLeft = ctrl.turnEndsAt
    ? Math.max(0, Math.round((ctrl.turnEndsAt - Date.now()) / 1000))
    : null;

  const status = (
    <View>
      <Text style={hud.status} testID="status" numberOfLines={2}>
        {statusText}
      </Text>
      {(freePaths > 0 && view.phase === 'main') || turnSecondsLeft !== null ? (
        <Text style={hud.statusSub}>
          {freePaths > 0 && view.phase === 'main' ? format(tr.ui.freePaths, { n: freePaths }) : ''}
          {turnSecondsLeft !== null && (
            <Text style={hud.timer}>
              {freePaths > 0 && view.phase === 'main' ? ' · ' : ''}
              {format(tr.ui.timeLeft, { s: turnSecondsLeft })}
            </Text>
          )}
        </Text>
      ) : null}
    </View>
  );

  const alerts =
    ctrl.error || (ctrl.connection && ctrl.connection !== 'connected') ? (
      <View>
        {ctrl.error && (
          <Text style={s.error} onPress={ctrl.clearError} accessibilityRole="alert">
            {ctrl.error}
          </Text>
        )}
        {ctrl.connection && ctrl.connection !== 'connected' && (
          <Text style={s.error}>
            {ctrl.connection === 'reconnecting' ? tr.ui.reconnecting : tr.ui.disconnected}
          </Text>
        )}
      </View>
    ) : null;

  const rolling = has('rollDice');
  const busy = !myTurn || view.phase !== 'main' || !!view.pending.length;
  const lastMove = ctrl.log.length ? ctrl.log[ctrl.log.length - 1].text : null;

  return (
    <SafeAreaView style={s.fill} edges={['top', 'bottom']}>
      <Backdrop width={width} height={height} />
      {header}
      <SeasonBar
        view={view}
        onPress={() => setSheet('season')}
        onLog={!wide || ctrl.onExit ? () => setSheet('log') : undefined}
      />
      <Scoreboard view={view} botSeats={ctrl.botSeats} />
      <View style={[s.fill, wide && { flexDirection: 'row' }]}>
        <View style={s.fill}>
          <Board view={view} targets={targets} onTarget={onTarget} flashHexes={flash} />
        </View>
        {wide && (
          <View style={s.sideLog}>
            <Text style={s.sideTitle}>{tr.ui.log}</Text>
            <GameLog log={ctrl.log} />
          </View>
        )}
      </View>
      <ActionPanel
        status={status}
        dice={
          <Dice
            dice={view.dice}
            seq={ctrl.eventSeq}
            animate={animations && ctrl.lastEvents.some((e) => e.type === 'diceRolled')}
          />
        }
        lastMove={wide ? null : lastMove}
        alerts={alerts}
        hand={<Hand view={view} />}
        actions={{
          primary: rolling
            ? {
                kind: 'roll',
                disabled: false,
                onPress: () => ctrl.dispatch({ player: me, type: 'rollDice' }),
              }
            : {
                kind: 'end',
                disabled: !has('endTurn'),
                onPress: () => {
                  setMode(null);
                  ctrl.dispatch({ player: me, type: 'endTurn' });
                },
              },
          build: {
            disabled: busy || rolling,
            active: !!mode,
            onPress: () => (mode ? setMode(null) : setSheet('build')),
          },
          trade: {
            disabled: busy || rolling || !!view.tradeOffer,
            onPress: () => setSheet('trade'),
          },
          cards: { onPress: () => setSheet('cards') },
        }}
      />

      {banner && animations && (
        <EventBanner
          key={banner.key}
          season={banner.season}
          event={banner.event}
          onClose={() => setBanner(null)}
        />
      )}

      {sheet === 'build' && (
        <BuildSheet
          view={view}
          legal={legal}
          onClose={() => setSheet(null)}
          onPick={(m) => {
            setMode(m);
            setSheet(null);
          }}
          onBuyCard={() => {
            ctrl.dispatch({ player: me, type: 'buyDevCard' });
            setSheet(null);
          }}
        />
      )}
      {sheet === 'trade' && !view.tradeOffer && (
        <TradeSheet view={view} dispatch={ctrl.dispatch} onClose={() => setSheet(null)} />
      )}
      {sheet === 'cards' && (
        <DevCardsSheet
          view={view}
          legal={legal}
          dispatch={ctrl.dispatch}
          onDog={() => setMode('dog')}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'log' && (
        <Sheet visible title={tr.ui.log} onClose={() => setSheet(null)}>
          <GameLog log={ctrl.log} />
          {ctrl.onExit && (
            <Button
              testID="exit-game"
              variant="ghost"
              label={ctrl.exitLabel ?? tr.ui.mainMenu}
              onPress={() => {
                setSheet(null);
                ctrl.onExit!();
              }}
            />
          )}
        </Sheet>
      )}
      {sheet === 'season' && (
        <Sheet visible title={tr.ui.season} onClose={() => setSheet(null)}>
          <SeasonInfo view={view} />
        </Sheet>
      )}
      {view.tradeOffer &&
        (view.tradeOffer.from === meSeat || view.tradeOffer.to.includes(meSeat)) && (
          <IncomingOfferSheet view={view} dispatch={ctrl.dispatch} />
        )}
      {pending?.kind === 'discard' && (
        <DiscardSheet
          key={view.step}
          view={view}
          count={pending.count}
          reason={pending.reason}
          dispatch={ctrl.dispatch}
        />
      )}
      {pending?.kind === 'pick' && (
        <PickSheet
          view={view}
          count={pending.count}
          reason={pending.reason}
          dispatch={ctrl.dispatch}
        />
      )}
      {victims && (
        <VictimSheet
          view={view}
          options={victims}
          onClose={() => setVictims(null)}
          onChoose={(a) => {
            setVictims(null);
            setMode(null);
            ctrl.dispatch(a);
          }}
        />
      )}
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => ({
  fill: { flex: 1, backgroundColor: t.c.bg },
  error: { color: t.c.danger, fontWeight: '700', textAlign: 'center', paddingVertical: 2 },
  sideLog: {
    width: 320,
    borderLeftWidth: t.dark ? 1 : 2,
    borderLeftColor: t.c.line,
    padding: 10,
    backgroundColor: t.c.panel,
  },
  sideTitle: { fontWeight: '800', fontSize: 16, color: t.c.ink, marginBottom: 6 },
}));
