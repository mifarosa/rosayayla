// zod schemas for everything a client can send. Anything that does not parse is
// rejected before it reaches the rules engine.

import { z } from 'zod';
import { BOT_KINDS, type Resource } from '@rosayayla/game-core';

const resource = z.enum(['lumber', 'brick', 'sheep', 'wheat', 'copper'] satisfies Resource[]);
const id = z.number().int().min(0).max(500);
const seat = z.number().int().min(0).max(3);
const count = z.number().int().min(0).max(99);
const counts = z.object({
  lumber: count,
  brick: count,
  sheep: count,
  wheat: count,
  copper: count,
});

const devCardPlay = z.discriminatedUnion('card', [
  z.object({ card: z.literal('shepherdDog'), hex: id, victim: seat.nullable() }),
  z.object({ card: z.literal('pickaxe') }),
  z.object({ card: z.literal('abundance'), resources: z.tuple([resource, resource]) }),
  z.object({ card: z.literal('marketDay'), resource }),
]);

/** Action without `player`: the server fills it in from the sender's seat. */
export const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('buildHouse'), vertex: id }),
  z.object({ type: z.literal('buildPath'), edge: id }),
  z.object({ type: z.literal('upgradeMansion'), vertex: id }),
  z.object({ type: z.literal('upgradeDairy'), vertex: id }),
  z.object({ type: z.literal('buyDevCard') }),
  z.object({ type: z.literal('playDevCard'), play: devCardPlay }),
  z.object({ type: z.literal('rollDice') }),
  z.object({ type: z.literal('discard'), resources: counts }),
  z.object({ type: z.literal('moveWolf'), hex: id, victim: seat.nullable() }),
  z.object({ type: z.literal('pickResource'), resource }),
  z.object({ type: z.literal('bankTrade'), give: resource, get: resource }),
  z.object({ type: z.literal('dairyTrade'), get: resource }),
  z.object({ type: z.literal('caravanTrade') }),
  z.object({
    type: z.literal('offerTrade'),
    give: counts,
    get: counts,
    to: z.array(seat).max(3),
  }),
  z.object({ type: z.literal('respondTrade'), accept: z.boolean() }),
  z.object({ type: z.literal('cancelTrade') }),
  z.object({ type: z.literal('contributeImece'), resource }),
  z.object({ type: z.literal('placeFountain'), hex: id }),
  z.object({ type: z.literal('endTurn') }),
]);

export const joinSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(20)
    .regex(/^[^<>\p{Cc}]+$/u),
  /** Device token chosen by the client; identifies the seat on rejoin. */
  token: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/),
});

export const settingsSchema = z
  .object({
    players: z.union([z.literal(3), z.literal(4)]),
    mode: z.enum(['full', 'basic']),
    botKind: z.enum(BOT_KINDS),
    fillBots: z.boolean(),
  })
  .partial();

export type RoomSettings = Required<z.infer<typeof settingsSchema>>;
