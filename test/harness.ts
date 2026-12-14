/**
 * Test harness: runs the real game rules with no browser, screen or sound.
 * A Kitchen loads one level with two keyboard players and lets a test walk
 * a cook up to a station and press Grab or hold Chop there.
 */
import * as THREE from 'three';
import type { Cook } from '../src/cook';
import { Game, type GameOutput, type Weather } from '../src/game';
import type { ControlState, DeviceId } from '../src/input';
import { LEVELS } from '../src/levels';
import type { Particles } from '../src/particles';
import type { Ingredient, Item, ItemKind, Tile, TileKind } from '../src/types';

/** The private parts of Game the tests drive directly. */
interface Internals {
  grab(c: Cook): void;
  use(c: Cook, dt: number): boolean;
  ping(c: Cook): void;
  tickRound(dt: number): void;
  spawn(kind: ItemKind, ing: Ingredient | null): Item;
  putOn(t: Tile, it: Item): void;
  addOrder(quiet: boolean, recipe?: string): void;
  nextWeatherIn: number;
}

const SIDES = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
] as const;

export const STEP = 1 / 60;

export function levelIndex(id: string): number {
  const k = LEVELS.findIndex((l) => l.id === id);
  if (k < 0) throw new Error(`no level "${id}"`);
  return k;
}

export function newGame(levelId: string): { game: Game; sounds: string[] } {
  const sounds: string[] = [];
  const out: GameOutput = { sound: (name) => void sounds.push(name), burst() {} };
  const fx = { burst() {}, update() {} } as unknown as Particles;
  return { game: new Game(new THREE.Scene(), out, fx, levelIndex(levelId)), sounds };
}

export class Kitchen {
  readonly game: Game;
  readonly sounds: string[];
  readonly me: Cook;
  readonly friend: Cook;
  private readonly g: Internals;

  constructor(levelId: string, players: DeviceId[] = ['kb1', 'kb2'], opts: { weather?: boolean } = {}) {
    ({ game: this.game, sounds: this.sounds } = newGame(levelId));
    this.g = this.game as unknown as Internals;
    const cooks = players.map((p) => this.game.assign(p)!);
    this.game.start();
    this.me = cooks[0];
    this.friend = cooks[1] ?? cooks[0];
    // Weather is random; tests switch it on explicitly.
    if (!opts.weather) this.g.nextWeatherIn = 1e9;
  }

  get toast(): string {
    return this.game.toast?.text ?? '';
  }
  get level() {
    return this.game.level;
  }

  tiles(kind: TileKind, pred: (t: Tile) => boolean = () => true): Tile[] {
    return this.level.tiles.filter((t) => t.kind === kind && pred(t));
  }
  tile(kind: TileKind, pred?: (t: Tile) => boolean): Tile {
    const t = this.tiles(kind, pred)[0];
    if (!t) throw new Error(`no ${kind} tile in ${this.game.def.id}`);
    return t;
  }
  crate(ing: Ingredient): Tile {
    return this.tile('crate', (t) => t.ingredient === ing);
  }
  /** A free floor tile next to t, if any. */
  side(t: Tile): Tile | null {
    for (const [di, dj] of SIDES) {
      const f = this.level.tile(t.i + di, t.j + dj);
      if (f && !f.solid) return f;
    }
    return null;
  }
  /** An empty counter someone can reach. */
  freeCounter(): Tile {
    return this.tile('counter', (t) => !t.item && !!this.side(t) && !this.level.canTiles.includes(t));
  }

  /** Walk (teleport) a cook to stand facing t. */
  stand(t: Tile, cook = this.me): void {
    for (const [di, dj] of SIDES) {
      const f = this.level.tile(t.i + di, t.j + dj);
      if (f && !f.solid) {
        cook.place(f.x, f.z);
        cook.dirX = -di;
        cook.dirZ = -dj;
        cook.target = t;
        return;
      }
    }
    throw new Error(`${t.kind} at ${t.i},${t.j} can't be reached`);
  }
  /** Press Grab facing t. */
  grab(t: Tile, cook = this.me): void {
    this.stand(t, cook);
    this.g.grab(cook);
  }
  /** Hold Chop facing t for some seconds. */
  hold(t: Tile, seconds: number, cook = this.me): void {
    this.stand(t, cook);
    for (let k = 0; k < Math.round(seconds / STEP); k++) this.g.use(cook, STEP);
  }
  /** Take an ingredient from its crate, chop it on a board and pick it back up. */
  chopped(ing: Ingredient, board = this.tile('board', (t) => !t.item), cook = this.me): Item {
    this.grab(this.crate(ing), cook);
    this.chopHeld(board, cook);
    return cook.held!;
  }
  /** Chop what the cook holds on a board and pick it back up. */
  chopHeld(board = this.tile('board', (t) => !t.item), cook = this.me): void {
    this.grab(board, cook);
    this.hold(board, 2, cook);
    this.grab(board, cook);
  }
  /** Put a ripe plant in a planter (skips the growing). */
  ripe(ing: Ingredient, planter = this.tile('planter')): Tile {
    planter.plant = { ing, growth: 1, water: 1, fert: false };
    return planter;
  }
  /** Run the round clock for some seconds (stations, plants, orders, weather). */
  wait(seconds: number): void {
    for (let k = 0; k < Math.round(seconds / STEP); k++) this.g.tickRound(STEP);
  }
  /** Run full game steps, with a control function per device. */
  run(seconds: number, read: (device: DeviceId, out: ControlState) => void = () => {}): void {
    for (let k = 0; k < Math.round(seconds / STEP); k++) {
      this.game.step(STEP, (d, o) => {
        o.mx = o.mz = 0;
        o.grab = o.use = o.dash = o.swap = o.ping = false;
        read(d, o);
        return o;
      });
    }
  }
  order(recipe: string): void {
    this.g.addOrder(true, recipe);
  }
  /** Serve what the cook holds, after making sure someone ordered it. */
  serve(recipe: string, cook = this.me): number {
    this.order(recipe);
    const before = this.game.score;
    this.grab(this.tile('serve'), cook);
    return this.game.score - before;
  }
  ping(cook = this.me): void {
    this.g.ping(cook);
  }
  weather(w: Weather): void {
    this.game.forceWeather(w);
  }
  startWeatherSoon(): void {
    this.g.nextWeatherIn = 0.5;
  }
}
