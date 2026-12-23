// Modal dialogs of the game screen.

import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg from 'react-native-svg';
import {
  RESOURCES,
  activeEvent,
  bankTradeRatio,
  costOf,
  emptyCounts,
  format,
  hasAtLeast,
  isWinterPricing,
  ownsDairy,
  toCounts,
  totalCount,
  tr,
  VP_CARDS,
  type Action,
  type CostKey,
  type DevCardType,
  type PlayerView,
  type Resource,
  type ResourceCounts,
  type Seat,
} from '@rosayayla/game-core';
import { CardGlyph } from '../glyphs';
import { Button, Chip, CostRow, ResourceBadge, ResourcePicker, Sheet, useUiStyles } from '../ui';
import { useTheme } from '../../theme';
import { Text } from '../Text';

type Dispatch = (a: Action) => void;

function myRes(view: PlayerView): ResourceCounts {
  return view.players[view.me!].resources ?? emptyCounts();
}

// ---------------------------------------------------------------------------

export type BuildMode = 'path' | 'house' | 'mansion' | 'dairy';

export function BuildSheet({
  view,
  legal,
  onPick,
  onBuyCard,
  onClose,
}: {
  view: PlayerView;
  legal: Action[];
  onPick: (m: BuildMode) => void;
  onBuyCard: () => void;
  onClose: () => void;
}) {
  const { c } = useTheme();
  const has = (t: Action['type']) => legal.some((a) => a.type === t);
  const winter = isWinterPricing(view);
  const items: { key: CostKey; mode?: BuildMode; enabled: boolean }[] = [
    { key: 'path', mode: 'path', enabled: has('buildPath') },
    { key: 'house', mode: 'house', enabled: has('buildHouse') },
    { key: 'mansion', mode: 'mansion', enabled: has('upgradeMansion') },
    { key: 'dairy', mode: 'dairy', enabled: has('upgradeDairy') },
    { key: 'devCard', enabled: has('buyDevCard') },
  ];
  return (
    <Sheet visible title={tr.ui.build} onClose={onClose} testID="build-sheet">
      {items.map((it) => {
        const cost = costOf(view, it.key);
        const normal = toCounts(view.config.costs[it.key]);
        const struck = emptyCounts();
        if (winter) for (const r of RESOURCES) struck[r] = Math.max(0, normal[r] - cost[r]);
        return (
          <Pressable
            key={it.key}
            testID={`build-${it.key}`}
            disabled={!it.enabled}
            onPress={() => (it.mode ? onPick(it.mode) : onBuyCard())}
            accessibilityRole="button"
            accessibilityState={{ disabled: !it.enabled }}
            style={{
              borderWidth: 2,
              borderColor: it.enabled ? c.primary : c.line,
              borderRadius: 12,
              padding: 10,
              opacity: it.enabled ? 1 : 0.5,
              gap: 4,
              minHeight: 44,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 17, fontWeight: '800', color: c.ink, flex: 1 }}>
                {tr.pieces[it.key]}
              </Text>
              <CostRow cost={cost} struck={struck} />
            </View>
            <Text style={{ fontSize: 13, color: c.inkSoft }}>{tr.pieceDescriptions[it.key]}</Text>
          </Pressable>
        );
      })}
    </Sheet>
  );
}

// ---------------------------------------------------------------------------

export function TradeSheet({
  view,
  dispatch,
  onClose,
}: {
  view: PlayerView;
  dispatch: Dispatch;
  onClose: () => void;
}) {
  const { c } = useTheme();
  const styles = useUiStyles();
  const me = view.me!;
  const player = view.players[me].id;
  const res = myRes(view);
  const [tab, setTab] = useState<'bank' | 'player'>('bank');
  const [give, setGive] = useState<Resource | null>(null);
  const [get, setGet] = useState<Resource | null>(null);
  const [offerGive, setOfferGive] = useState<ResourceCounts>(emptyCounts());
  const [offerGet, setOfferGet] = useState<ResourceCounts>(emptyCounts());
  const others = view.players.map((_, i) => i).filter((i) => i !== me);
  const [targets, setTargets] = useState<Seat[]>(others);
  const ev = activeEvent(view);
  const offersLeft = view.config.maxTradeOffersPerTurn - view.tradeOffersThisTurn;

  const ratio = give ? bankTradeRatio(view, me, give) : null;
  const canBank =
    give && get && give !== get && ratio !== null && res[give] >= ratio && view.bank[get] > 0;
  const canOffer =
    totalCount(offerGive) > 0 &&
    totalCount(offerGet) > 0 &&
    hasAtLeast(res, offerGive) &&
    targets.length > 0 &&
    offersLeft > 0;

  return (
    <Sheet visible title={tr.ui.trade} onClose={onClose} testID="trade-sheet">
      <View style={styles.row}>
        <Chip
          label={tr.ui.bankTrade}
          selected={tab === 'bank'}
          onPress={() => setTab('bank')}
          testID="tab-bank"
        />
        <Chip
          label={tr.ui.playerTrade}
          selected={tab === 'player'}
          onPress={() => setTab('player')}
          testID="tab-player"
        />
      </View>
      {tab === 'bank' ? (
        <View style={{ gap: 10 }}>
          <Text style={styles.label}>{tr.ui.give}</Text>
          <View style={styles.row}>
            {RESOURCES.map((r) => {
              const rr = bankTradeRatio(view, me, r);
              return (
                <Pressable
                  key={r}
                  testID={`give-${r}`}
                  onPress={() => setGive(r)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: give === r }}
                  style={{
                    alignItems: 'center',
                    padding: 4,
                    borderRadius: 10,
                    borderWidth: 2,
                    borderColor: give === r ? c.primary : 'transparent',
                    minWidth: 44,
                  }}
                >
                  <ResourceBadge resource={r} count={res[r]} dim={res[r] < rr} />
                  <Text style={{ fontSize: 12, color: c.inkSoft }}>
                    {format(tr.ui.ratio, { n: rr })}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.label}>{tr.ui.get}</Text>
          <View style={styles.row}>
            {RESOURCES.map((r) => (
              <Pressable
                key={r}
                testID={`get-${r}`}
                onPress={() => setGet(r)}
                accessibilityRole="radio"
                accessibilityState={{ selected: get === r }}
                style={{
                  padding: 4,
                  borderRadius: 10,
                  borderWidth: 2,
                  borderColor: get === r ? c.primary : 'transparent',
                  minWidth: 44,
                }}
              >
                <ResourceBadge resource={r} dim={view.bank[r] === 0} />
              </Pressable>
            ))}
          </View>
          <Button
            testID="do-bank-trade"
            label={
              give && ratio
                ? `${ratio} ${tr.resources[give]} → 1 ${get ? tr.resources[get] : '?'}`
                : tr.ui.bankTrade
            }
            disabled={!canBank}
            onPress={() => give && get && dispatch({ player, type: 'bankTrade', give, get })}
          />
          {ownsDairy(view, me) && (
            <View style={{ gap: 6 }}>
              <Text style={styles.label}>{tr.ui.dairyTrade}</Text>
              <View style={styles.row}>
                {RESOURCES.filter((r) => r !== 'sheep').map((r) => (
                  <Button
                    key={r}
                    small
                    variant="secondary"
                    label={tr.resources[r]}
                    disabled={res.sheep < view.config.dairy.tradeGiveSheep || view.bank[r] === 0}
                    onPress={() => dispatch({ player, type: 'dairyTrade', get: r })}
                  />
                ))}
              </View>
            </View>
          )}
          {ev === 'caravan' && (
            <Button
              variant="secondary"
              label={tr.ui.caravanTrade}
              disabled={!hasAtLeast(res, toCounts(view.config.events.caravan.give))}
              onPress={() => dispatch({ player, type: 'caravanTrade' })}
            />
          )}
          {ev === 'imece' && (
            <View style={{ gap: 6 }}>
              <Text style={styles.label}>
                {tr.ui.imece} · {format(tr.ui.imeceProgress, { n: view.seasonState!.imece[me] })}
              </Text>
              <View style={styles.row}>
                {RESOURCES.map((r) => (
                  <Button
                    key={r}
                    small
                    variant="ghost"
                    label={tr.resources[r]}
                    disabled={res[r] === 0}
                    onPress={() => dispatch({ player, type: 'contributeImece', resource: r })}
                  />
                ))}
              </View>
            </View>
          )}
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <Text style={styles.label}>{tr.ui.youGive}</Text>
          <ResourcePicker
            value={offerGive}
            onChange={setOfferGive}
            max={res}
            testIDPrefix="offer-give"
          />
          <Text style={styles.label}>{tr.ui.youGet}</Text>
          <ResourcePicker value={offerGet} onChange={setOfferGet} testIDPrefix="offer-get" />
          <View style={styles.row}>
            {others.map((s) => (
              <Chip
                key={s}
                label={view.players[s].name}
                selected={targets.includes(s)}
                onPress={() =>
                  setTargets(targets.includes(s) ? targets.filter((x) => x !== s) : [...targets, s])
                }
              />
            ))}
          </View>
          <Button
            testID="do-offer"
            label={`${tr.ui.offer} (${Math.max(0, offersLeft)})`}
            disabled={!canOffer}
            onPress={() => {
              dispatch({ player, type: 'offerTrade', give: offerGive, get: offerGet, to: targets });
              onClose();
            }}
          />
        </View>
      )}
    </Sheet>
  );
}

// ---------------------------------------------------------------------------

export function IncomingOfferSheet({ view, dispatch }: { view: PlayerView; dispatch: Dispatch }) {
  const styles = useUiStyles();
  const offer = view.tradeOffer!;
  const me = view.me!;
  const player = view.players[me].id;
  const mine = offer.from === me;
  const canAccept = hasAtLeast(myRes(view), offer.get);
  const pendingFor = offer.to.filter((s) => !offer.rejected.includes(s));
  return (
    <Sheet
      visible
      title={
        mine
          ? tr.ui.playerTrade
          : format(tr.ui.incomingOffer, { name: view.players[offer.from].name })
      }
      testID="offer-sheet"
    >
      <Text style={styles.label}>
        {mine ? tr.ui.youGive : `${view.players[offer.from].name} → ${tr.ui.you}`}
      </Text>
      <CountsRow counts={offer.give} />
      <Text style={styles.label}>
        {mine ? tr.ui.youGet : `${tr.ui.you} → ${view.players[offer.from].name}`}
      </Text>
      <CountsRow counts={offer.get} />
      {mine ? (
        <>
          <Text style={styles.body}>
            {tr.ui.waitingResponses} {pendingFor.map((s) => view.players[s].name).join(', ')}
          </Text>
          <Button
            label={tr.ui.cancel}
            variant="ghost"
            onPress={() => dispatch({ player, type: 'cancelTrade' })}
          />
        </>
      ) : offer.to.includes(me) && !offer.rejected.includes(me) ? (
        <View style={styles.row}>
          <Button
            testID="accept-offer"
            label={tr.ui.accept}
            disabled={!canAccept}
            onPress={() => dispatch({ player, type: 'respondTrade', accept: true })}
          />
          <Button
            testID="reject-offer"
            label={tr.ui.reject}
            variant="ghost"
            onPress={() => dispatch({ player, type: 'respondTrade', accept: false })}
          />
        </View>
      ) : (
        <Text style={styles.body}>{tr.ui.waitingResponses}</Text>
      )}
    </Sheet>
  );
}

function CountsRow({ counts }: { counts: ResourceCounts }) {
  const styles = useUiStyles();
  return (
    <View style={styles.row}>
      {RESOURCES.filter((r) => counts[r] > 0).map((r) => (
        <ResourceBadge key={r} resource={r} count={counts[r]} />
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------

export function DiscardSheet({
  view,
  count,
  dispatch,
  reason,
}: {
  view: PlayerView;
  count: number;
  dispatch: Dispatch;
  reason: string;
}) {
  const res = myRes(view);
  const [sel, setSel] = useState<ResourceCounts>(emptyCounts());
  const player = view.players[view.me!].id;
  return (
    <Sheet
      visible
      title={`${format(tr.ui.discardTitle, { count })} · ${tr.pendingReasons[reason] ?? ''}`}
      testID="discard-sheet"
    >
      <ResourcePicker value={sel} onChange={setSel} max={res} testIDPrefix="discard" />
      <Button
        testID="confirm-discard"
        label={`${tr.ui.confirm} (${totalCount(sel)}/${count})`}
        disabled={totalCount(sel) !== count}
        onPress={() => dispatch({ player, type: 'discard', resources: sel })}
      />
    </Sheet>
  );
}

export function PickSheet({
  view,
  count,
  reason,
  dispatch,
}: {
  view: PlayerView;
  count: number;
  reason: string;
  dispatch: Dispatch;
}) {
  const { c } = useTheme();
  const styles = useUiStyles();
  const player = view.players[view.me!].id;
  return (
    <Sheet
      visible
      title={`${format(tr.ui.pickTitle, { count })} · ${tr.pendingReasons[reason] ?? ''}`}
      testID="pick-sheet"
    >
      <View style={styles.row}>
        {RESOURCES.map((r) => (
          <Pressable
            key={r}
            testID={`pick-${r}`}
            accessibilityRole="button"
            accessibilityLabel={tr.resources[r]}
            disabled={view.bank[r] === 0}
            onPress={() => dispatch({ player, type: 'pickResource', resource: r })}
            style={{ alignItems: 'center', gap: 2, padding: 6, minWidth: 56, minHeight: 44 }}
          >
            <ResourceBadge resource={r} size={30} dim={view.bank[r] === 0} />
            <Text style={{ fontSize: 12, color: c.ink }}>{tr.resources[r]}</Text>
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}

export function VictimSheet({
  view,
  options,
  onChoose,
  onClose,
}: {
  view: PlayerView;
  options: Action[];
  onChoose: (a: Action) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  return (
    <Sheet visible title={tr.ui.selectVictim} onClose={onClose} testID="victim-sheet">
      {options.map((a, i) => {
        const victim =
          a.type === 'moveWolf'
            ? a.victim
            : a.type === 'playDevCard' && a.play.card === 'shepherdDog'
              ? a.play.victim
              : null;
        if (victim === null) return null;
        return (
          <Button
            key={i}
            label={`${view.players[victim].name} (${view.players[victim].resourceCount} ${tr.ui.cards})`}
            variant="ghost"
            icon={
              <View
                style={{
                  width: 16,
                  height: 16,
                  borderRadius: 8,
                  backgroundColor: t.players[victim],
                  borderWidth: 1.5,
                  borderColor: t.playerStroke[victim],
                }}
              />
            }
            onPress={() => onChoose(a)}
          />
        );
      })}
    </Sheet>
  );
}

// ---------------------------------------------------------------------------

export function DevCardsSheet({
  view,
  legal,
  dispatch,
  onDog,
  onClose,
}: {
  view: PlayerView;
  legal: Action[];
  dispatch: Dispatch;
  onDog: () => void;
  onClose: () => void;
}) {
  const { c } = useTheme();
  const styles = useUiStyles();
  const me = view.players[view.me!];
  const player = me.id;
  const [abundance, setAbundance] = useState<Resource[]>([]);
  const cards = me.devCards ?? [];
  const fresh = me.newDevCards ?? [];
  const playable = useMemo(
    () => new Set<string>(legal.flatMap((a) => (a.type === 'playDevCard' ? [a.play.card] : []))),
    [legal],
  );
  const grouped = new Map<DevCardType, number>();
  for (const c of cards) grouped.set(c, (grouped.get(c) ?? 0) + 1);

  const renderCard = (card: DevCardType, count: number, isNew: boolean) => {
    const vp = VP_CARDS.includes(card);
    const canPlay = !isNew && !vp && playable.has(card);
    return (
      <View
        key={`${card}-${isNew}`}
        style={{
          flexDirection: 'row',
          gap: 10,
          alignItems: 'center',
          borderWidth: 2,
          borderColor: c.line,
          borderRadius: 12,
          padding: 10,
        }}
      >
        <Svg width={36} height={36} viewBox="0 0 24 24">
          <CardGlyph color={vp ? c.accent : c.secondary} />
        </Svg>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '800', fontSize: 16, color: c.ink }}>
            {tr.devCards[card]} {count > 1 ? `×${count}` : ''}
          </Text>
          <Text style={{ fontSize: 13, color: c.inkSoft }}>{tr.devCardDescriptions[card]}</Text>
          {isNew && <Text style={{ fontSize: 12, color: c.danger }}>{tr.ui.newCardNote}</Text>}
          {card === 'abundance' && canPlay && (
            <View style={[styles.row, { marginTop: 6 }]}>
              {RESOURCES.map((r) => (
                <Pressable
                  key={r}
                  onPress={() => setAbundance(abundance.length >= 2 ? [r] : [...abundance, r])}
                  style={{ minWidth: 44, minHeight: 44, justifyContent: 'center' }}
                >
                  <ResourceBadge
                    resource={r}
                    count={abundance.filter((x) => x === r).length}
                    size={20}
                  />
                </Pressable>
              ))}
            </View>
          )}
          {card === 'marketDay' && canPlay && (
            <View style={[styles.row, { marginTop: 6 }]}>
              {RESOURCES.map((r) => (
                <Button
                  key={r}
                  small
                  variant="secondary"
                  label={tr.resources[r]}
                  onPress={() =>
                    dispatch({
                      player,
                      type: 'playDevCard',
                      play: { card: 'marketDay', resource: r },
                    })
                  }
                />
              ))}
            </View>
          )}
        </View>
        {canPlay && card !== 'marketDay' && (
          <Button
            small
            label={tr.ui.playCard}
            disabled={card === 'abundance' && abundance.length !== 2}
            onPress={() => {
              if (card === 'shepherdDog') onDog();
              else if (card === 'pickaxe')
                dispatch({ player, type: 'playDevCard', play: { card: 'pickaxe' } });
              else if (card === 'abundance' && abundance.length === 2)
                dispatch({
                  player,
                  type: 'playDevCard',
                  play: { card: 'abundance', resources: [abundance[0], abundance[1]] },
                });
              onClose();
            }}
          />
        )}
      </View>
    );
  };

  const freshGrouped = new Map<DevCardType, number>();
  for (const c of fresh) freshGrouped.set(c, (freshGrouped.get(c) ?? 0) + 1);
  return (
    <Sheet visible title={tr.ui.devCards} onClose={onClose} testID="cards-sheet">
      {cards.length + fresh.length === 0 && <Text style={styles.body}>{tr.ui.noCards}</Text>}
      {[...grouped.entries()].map(([c, n]) => renderCard(c, n, false))}
      {[...freshGrouped.entries()].map(([c, n]) => renderCard(c, n, true))}
      {me.playedDevCards.length > 0 && (
        <Text style={{ fontSize: 13, color: c.inkSoft }}>
          {me.playedDevCards.map((c) => tr.devCards[c]).join(', ')}
        </Text>
      )}
    </Sheet>
  );
}

export function FountainHint({ view }: { view: PlayerView }) {
  const styles = useUiStyles();
  return (
    <Text style={styles.body}>
      {tr.ui.fountain}: {tr.ui.selectHex} ({view.fountains.length + 1})
    </Text>
  );
}
