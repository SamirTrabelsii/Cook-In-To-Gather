import { ING, INGREDIENT_LIST } from '../ingredients';
import type { GameState } from '../game';
import type { Ingredient } from '../types';

// Everything sent between players. Arrays instead of objects keep packets small:
// a cook snapshot is ~60 bytes of JSON.

/** Host → guests, reliable, whenever the world changes (and every 2 s). */
export interface WorldMsg {
  t: 'w';
  v: number;
  /** level index */
  lv: number;
  st: GameState;
  /** score, served, time left */
  sc: number;
  sv: number;
  /** orders expired, pots burnt */
  ex: number;
  bu: number;
  /** fertiliser bags made */
  co: number;
  /** combo: [length (0 or 1 = none), seconds left to keep it, best this round] */
  cb: [number, number, number];
  /** last order served: [seq, order id, cook, serving tile, points, combo] or null */
  sf: [number, number, number, number, number, number] | null;
  /** weather and seconds left */
  we: [string, number];
  /** pings: [seq, tile, icon, cook] */
  pg: [number, number, string, number][];
  tl: number;
  /** dinner rush: [seconds left, tile the cat blocks or -1, ids of the orders to clear] */
  ru: [number, number, number[]];
  /** relaxed round (50% more time; scores saved apart): 1 or 0 */
  rx: number;
  bots: number;
  /** [id, recipe id, time left, total time] */
  or: [number, string, number, number][];
  /** [control, active, idle] per cook */
  ck: [string, number, number][];
  /** tutorial guide: [step, ingredient letter, target tile] or null */
  gd: [string, string, number] | null;
  it: ItemWire[];
  ts: TileWire[];
  /** [text, good, seq] */
  to: [string, number, number] | null;
}

/**
 * [id, kind (0 ingredient, 1 plate, 2 pot, 3 seed, 4 can, 5 pizza, 6 fertiliser), ingredient letter, chopped, chop progress,
 *  contents letters, where, soup letter, dirty, count, cook, burn, water]
 * where ≥ 0 is a tile index, < 0 is cook -where-1.
 */
export type ItemWire = [number, number, string, number, number, string, number, string, number, number, number, number, number];
/** Station state: [tile index, plates/dirty/bag count, clean plates, wash/compost progress, plant letter, growth, water, fertilised] */
export type TileWire = [number, number, number, number, string, number, number, number];

/** Host → guests, unreliable, 30 times a second. */
export interface SnapMsg {
  t: 's';
  /** host tick */
  k: number;
  /** level index, so a snapshot from the old kitchen is ignored */
  lv: number;
  c: CookWire[];
  /** two numbers per progress tile (chop, cook/burn, wash, growth/water) */
  b: number[];
}
/** [x, z, vx, vz, dirX, dirZ, dashT, dashCd, moving, chopping, last input seq applied (or -1)] */
export type CookWire = [number, number, number, number, number, number, number, number, number, number, number];

/** Host → guests, reliable: sounds and particles that happened this tick. */
export interface FxMsg {
  t: 'fx';
  e: FxWire[];
}
/** [0, sound, pan] or [1, x, y, z, color, count, speed, up, size, gravity] */
export type FxWire = [0, string, number] | [1, number, number, number, number, number, number, number, number, number];

/** Guest → host, unreliable, every tick. Each device sends its last 8 inputs so a lost packet costs nothing. */
export interface InputMsg {
  t: 'in';
  d: Record<string, InputWire[]>;
}
/** [seq, mx, mz, flags: 1 grab, 2 dash, 4 use] */
export type InputWire = [number, number, number, number];

/** Guest → host, reliable: one of my local devices pressed something (join / restart). */
export interface JoinMsg {
  t: 'join';
  dev: string;
}

export type HostMsg = WorldMsg | SnapMsg | FxMsg;
export type GuestMsg = InputMsg | JoinMsg;

export const FLAG_GRAB = 1;
export const FLAG_DASH = 2;
export const FLAG_USE = 4;
export const FLAG_SWAP = 8;
export const FLAG_PING = 16;

const TO_CODE: Record<Ingredient, string> = Object.fromEntries(INGREDIENT_LIST.map((i) => [i, ING[i].code])) as Record<Ingredient, string>;
const FROM_CODE: Record<string, Ingredient> = Object.fromEntries(Object.entries(TO_CODE).map(([k, v]) => [v, k as Ingredient]));
export const ingCode = (i: Ingredient | null): string => (i ? TO_CODE[i] : '');
export const ingFromCode = (c: string): Ingredient | null => FROM_CODE[c] ?? null;
export const ingsFromCodes = (s: string): Ingredient[] => [...s].map((c) => FROM_CODE[c]).filter((i): i is Ingredient => !!i);

export const r2 = (n: number): number => Math.round(n * 100) / 100;
export const r3 = (n: number): number => Math.round(n * 1000) / 1000;
