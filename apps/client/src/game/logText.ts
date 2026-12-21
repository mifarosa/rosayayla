// Turns engine events into Turkish log lines (texts come from the locale file).

import {
  format,
  getTopology,
  RESOURCES,
  tr,
  type GameEvent,
  type PlayerView,
  type ResourceCounts,
} from '@rosayayla/game-core';

function countsText(c: ResourceCounts): string {
  return RESOURCES.filter((r) => c[r] > 0)
    .map((r) => `${c[r]} ${tr.resources[r]}`)
    .join(', ');
}

export function eventText(e: GameEvent, view: PlayerView): string | null {
  const name = (seat: number | null) => (seat === null ? '—' : (view.players[seat]?.name ?? '?'));
  const L = tr.log;
  switch (e.type) {
    case 'gameStarted':
      return L.gameStarted;
    case 'built': {
      const key = `built${e.piece}` as keyof typeof L;
      return format(L[key], { name: name(e.seat) });
    }
    case 'setupResources':
      return format(L.setupResources, {
        name: name(e.seat),
        resources: countsText(e.resources) || '—',
      });
    case 'diceRolled':
      return format(L.diceRolled, {
        name: name(e.seat),
        a: e.dice[0],
        b: e.dice[1],
        sum: e.dice[0] + e.dice[1],
      });
    case 'produced': {
      const parts = e.gains
        .map((g, seat) => {
          const t = countsText(g);
          return t ? `${name(seat)}: ${t}` : null;
        })
        .filter(Boolean);
      return parts.length ? format(L.produced, { summary: parts.join(' · ') }) : L.producedNothing;
    }
    case 'cheese':
      return format(L.cheese, { name: name(e.seat), count: e.picks });
    case 'discarded':
      return format(L.discarded, {
        name: name(e.seat),
        count: Object.values(e.resources).reduce((a, b) => a + b, 0),
      });
    case 'wolfMoved': {
      const t = view.hexes[e.hex]?.terrain;
      return format(L.wolfMoved, { name: name(e.seat), terrain: t ? tr.terrains[t] : '?' });
    }
    case 'stolen':
      if (e.resource === null) {
        return e.reason === 'wedding' || e.reason === 'wolf'
          ? format(L.stolen, { thief: name(e.thief), victim: name(e.victim) })
          : null;
      }
      return format(L.stolenKnown, {
        thief: name(e.thief),
        victim: name(e.victim),
        resource: tr.resources[e.resource],
      });
    case 'devCardBought':
      return e.card
        ? format(L.devCardBoughtKnown, { name: name(e.seat), card: tr.devCards[e.card] })
        : format(L.devCardBought, { name: name(e.seat) });
    case 'devCardPlayed':
      return format(L.devCardPlayed, { name: name(e.seat), card: tr.devCards[e.play.card] });
    case 'marketDayCollected':
      return format(L.marketDayCollected, {
        name: name(e.seat),
        amount: e.amount,
        resource: tr.resources[e.resource],
      });
    case 'picked':
      return format(L.picked, {
        name: name(e.seat),
        resource: tr.resources[e.resource],
        reason: tr.pendingReasons[e.reason] ?? e.reason,
      });
    case 'bankTraded':
      return format(L.bankTraded, {
        name: name(e.seat),
        amount: e.giveAmount,
        give: tr.resources[e.give],
        get: tr.resources[e.get],
      });
    case 'dairyTraded':
      return format(L.dairyTraded, { name: name(e.seat), get: tr.resources[e.get] });
    case 'caravanTraded':
      return format(L.caravanTraded, { name: name(e.seat) });
    case 'tradeOffered':
      return `${format(L.tradeOffered, { name: name(e.offer.from) })} ${countsText(e.offer.give)} → ${countsText(e.offer.get)}`;
    case 'tradeRejected':
      return format(L.tradeRejected, { name: name(e.seat) });
    case 'tradeAccepted':
      return format(L.tradeAccepted, { from: name(e.from), to: name(e.to) });
    case 'tradeClosed':
      return e.reason === 'allRejected' ? L.tradeClosed : null;
    case 'imeceContributed':
      return format(L.imeceContributed, {
        name: name(e.seat),
        resource: tr.resources[e.resource],
        total: e.total,
      });
    case 'fountainPlaced':
      return format(L.fountainPlaced, {
        name: name(e.seat),
        terrain: tr.terrains[view.hexes[e.hex].terrain],
      });
    case 'seasonStarted':
      return e.event
        ? format(L.seasonStartedEvent, { season: tr.seasons[e.season], event: tr.events[e.event] })
        : format(L.seasonStarted, { season: tr.seasons[e.season] });
    case 'seasonEnded':
      return null;
    case 'eventPaid':
      return format(L.eventPaid, { name: name(e.seat), resource: tr.resources[e.resource] });
    case 'headmanChosen':
      return format(L.headmanChosen, { name: name(e.seat) });
    case 'hailStruck':
      return L.hailStruck;
    case 'awardChanged':
      return e.to === null
        ? format(L.awardLost, { award: tr.awards[e.award] })
        : format(L.awardChanged, { award: tr.awards[e.award], name: name(e.to) });
    case 'turnStarted':
      return format(L.turnStarted, { name: name(e.seat) });
    case 'turnEnded':
      return null;
    case 'gameOver':
      return format(L.gameOver, { name: name(e.winner) });
  }
}

/** Hexes that produced in a 'produced' event (for a short highlight). */
export function producingHexes(view: PlayerView, events: GameEvent[]): number[] {
  const roll = events.find((e) => e.type === 'diceRolled');
  if (!roll || roll.type !== 'diceRolled') return [];
  const sum = roll.dice[0] + roll.dice[1];
  getTopology(view.config.board.rowLengths);
  return view.hexes.map((h, i) => (h.number === sum ? i : -1)).filter((i) => i >= 0);
}
