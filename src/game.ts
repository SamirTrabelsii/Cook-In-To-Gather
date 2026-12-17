import * as THREE from 'three';
import type { SfxName } from './audio';
import { Cook, separateCooks } from './cook';
import type { ControlState, DeviceId } from './input';
import { boils, bowlName, canUse, ICON, ING, ING_COLOR, ING_NAME, isBowl, isSheet, onBoard, rolls } from './ingredients';
import { createItem, pizzaBurnt, potBurnt, potCapacity, potDone, potFull, refreshItemMesh } from './items';
import { BELT_TIME, COUNTER_H, Level } from './level';
import { LEVELS, pizzaKey, plateKey, recipeKey, RECIPES, sushiKey, type LevelDef } from './levels';
import { ingCode, ingFromCode, ingsFromCodes, r2, type ItemWire, type TileWire, type WorldMsg } from './net/protocol';
import type { Particles } from './particles';
import type { Ingredient, Item, ItemKind, Order, Tile } from './types';

export { ING_COLOR };

/** Where sounds and particles go: played locally, and on the host also sent to guests. */
export interface GameOutput {
  sound(name: SfxName, pan: number): void;
  burst(x: number, y: number, z: number, color: number, count: number, speed: number, up?: number, size?: number, grav?: number): void;
}

const CHOP_TIME = 1.4;
const COOK_TIME = 9;
const BURN_TIME = 12;
const BURN_WARN = 0.3;
const WASH_TIME = 2;
const GROW_TIME = 15;
const DRY_TIME = 12;
const RETURN_DELAY = 7;
const BAKE_TIME = 8;
const PIZZA_BURN_TIME = 10;
/** Scraps per fertiliser bag, bags a compost bin can hold, and points per bag. */
const COMPOST_PER_BAG = 3;
const MAX_BAGS = 3;
const BAG_POINTS = 5;
const WEATHER_TIME = 18;
const HEAT_DRYING = 3;
const PING_TIME = 3;
const KIND_CODE: ItemKind[] = ['ingredient', 'plate', 'pot', 'seed', 'can', 'pizza', 'fert', 'sushi', 'log'];
/** Seconds of holding Chop to roll sushi on a mat. */
const ROLL_TIME = 1.6;
/** Orders served within this many seconds of each other build a combo, up to ×4; each step adds a tip. */
export const COMBO_WINDOW = 8;
export const COMBO_MAX = 4;
export const COMBO_TIP = 5;
/** Ticks while food is about to burn: this far apart at the warning, speeding up to the last one. */
const TICK_SLOW = 0.7;
const TICK_FAST = 0.14;

/** The last order served, so every screen can show the stamp, the coins and the cook's hop. */
export interface ServeEvent {
  seq: number;
  /** Order id (its ticket). */
  order: number;
  /** Index of the cook who served it. */
  cook: number;
  /** Serving counter tile index. */
  tile: number;
  /** Points earned, combo bonus included. */
  pts: number;
  /** Combo length after this serve (1 = no combo). */
  combo: number;
}

/** Scratch vector for steam positions (no allocation per frame). */
const STEAM_AT = new THREE.Vector3();

export type Weather = 'clear' | 'rain' | 'heat';
export interface Ping {
  seq: number;
  tile: number;
  icon: string;
  cook: number;
  t: number;
}

export type GameState = 'title' | 'playing' | 'over';

/** Training round: what to do next, and where. 'move' comes first, until a cook has walked a little. */
export type GuideStep = 'move' | 'take' | 'board' | 'chop' | 'plate' | 'serve';
/** Training: the "move" hint goes once a cook has walked this far (in tiles) or picked something up. */
export const GUIDE_WALK = 0.9;
export interface Guide {
  step: GuideStep;
  ing: Ingredient | null;
  /** Tile index the arrow points at, or -1. */
  target: number;
}

/** Solo players get more time per order and fewer orders. */
const SOLO_ORDER_EVERY = 1.35;
const SOLO_EXTRA_TIME = 20;
/** Seconds of warning before the dinner bell, and the extra time a lone player gets to clear a rush. */
const RUSH_WARNING = 3;
const SOLO_RUSH_EXTRA = 10;
/** Seconds one log burns (longer alone), and when the gauge starts to flash. */
const FIRE_TIME = 40;
const SOLO_FIRE = 1.5;
const FIRE_LOW = 0.25;
/** Relaxed mode: the round lasts this many times longer. */
export const RELAXED_TIME = 1.5;

export class Game {
  state: GameState = 'title';
  levelIndex = -1;
  level!: Level;
  score = 0;
  served = 0;
  expired = 0;
  burnt = 0;
  /** Fertiliser bags made from compost this round. */
  composted = 0;
  /** Quick serves in a row (1 = a single serve, 2–4 = a combo) and seconds left to keep it going. */
  combo = 0;
  comboLeft = 0;
  /** Best combo this round. */
  bestCombo = 0;
  lastServe: ServeEvent | null = null;
  private serveSeq = 0;
  private warnSprites: THREE.Sprite[] = [];
  weather: Weather = 'clear';
  weatherLeft = 0;
  private nextWeatherIn = 0;
  pings: Ping[] = [];
  private pingSeq = 0;
  private pingSprites: THREE.Sprite[] = [];
  timeLeft = 0;
  orders: Order[] = [];
  /** Bumped whenever something players can see changes, so the HUD and guests update only then. */
  version = 0;
  toast: { text: string; t: number; good: boolean; seq: number } | null = null;
  botsEnabled = false;
  /** This round started with one player, who controls two cooks and swaps between them. */
  solo = false;
  /** Relaxed mode (set before start): the round clock is 50% longer. */
  relaxed = false;
  private swappedAt = -1;
  guide: Guide | null = null;
  /** Training: where each cook started, to see when someone has walked (host only). */
  private guideFrom: [number, number][] = [];
  private guideWalked = false;
  private arrow: THREE.Mesh;
  /** Menu presses from players while no round is running (title and results screens). */
  readonly menu = { grab: false, back: false, move: 0 };
  readonly cooks: Cook[] = [];
  private items = new Map<number, Item>();
  private nextOrderIn = 0;
  /** Dinner rush: seconds left to clear it (0: no rush) and the orders still to serve. */
  rushLeft = 0;
  readonly rushOrders = new Set<number>();
  private nextRushIn = 0;
  private rushCount = 0;
  private orderSeq = 1;
  private toastSeq = 0;
  private tick = 0;
  private returns: number[] = [];
  /** Per-tile sound/effect timers (bubbling pots, alarms, washing). */
  private timers = new Map<number, number>();
  private fxTime = 0;

  constructor(
    private scene: THREE.Scene,
    private out: GameOutput,
    private fx: Particles,
    levelIndex = 0,
  ) {
    this.arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.42, 4),
      new THREE.MeshStandardMaterial({ color: 0xffd23e, emissive: 0xffb000, emissiveIntensity: 0.7, roughness: 0.4 }),
    );
    this.arrow.rotation.x = Math.PI;
    this.arrow.visible = false;
    scene.add(this.arrow);
    for (let k = 0; k < 4; k++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, transparent: true }));
      sp.renderOrder = 20;
      sp.visible = false;
      sp.scale.setScalar(1.15);
      this.pingSprites.push(sp);
      scene.add(sp);
    }
    // Burn warnings: a pulsing badge over a pot or pizza about to burn (a few at most at once).
    for (let k = 0; k < 6; k++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, transparent: true }));
      sp.renderOrder = 19;
      sp.visible = false;
      this.warnSprites.push(sp);
      scene.add(sp);
    }
    for (let k = 0; k < 4; k++) {
      const c = new Cook(k);
      c.active = false;
      c.root.visible = false;
      this.cooks.push(c);
      scene.add(c.root, c.marker);
    }
    this.loadLevel(levelIndex);
  }

  get def(): LevelDef {
    return this.level.def;
  }
  get itemCount(): number {
    return this.items.size;
  }

  /** Switch kitchens (only between rounds). */
  loadLevel(index: number): void {
    index = Math.max(0, Math.min(LEVELS.length - 1, index));
    if (index === this.levelIndex) return;
    this.clearItems();
    this.level?.dispose();
    this.levelIndex = index;
    this.level = new Level(LEVELS[index]);
    this.level.resetStations(0);
    this.scene.add(this.level.group);
    this.cooks.forEach((c, k) => c.place(...this.level.spawns[k]));
    this.version++;
  }

  start(): void {
    this.clearItems();
    const def = this.def;
    this.level.resetStations(def.dirtyPlates ? def.plates : -1);
    if (def.wood) for (const t of this.level.tilesOf('oven')) t.progress = 1;
    for (const t of this.level.potTiles) this.putOn(t, this.spawn('pot', null));
    for (const t of this.level.canTiles) this.putOn(t, this.spawn('can', null));
    this.cooks.forEach((c, k) => c.place(...this.level.spawns[k]));
    this.score = this.served = this.expired = this.burnt = this.composted = 0;
    this.combo = this.comboLeft = this.bestCombo = 0;
    this.lastServe = null;
    this.weather = 'clear';
    this.weatherLeft = 0;
    this.nextWeatherIn = 28 + Math.random() * 10;
    this.pings = [];
    this.timeLeft = def.time * (this.relaxed ? RELAXED_TIME : 1);
    this.orders = [];
    this.orderSeq = 1;
    this.returns = [];
    this.rushLeft = 0;
    this.rushOrders.clear();
    this.rushCount = 0;
    this.nextRushIn = def.rush?.every ?? 0;
    this.timers.clear();
    this.setupSolo();
    this.nextOrderIn = def.orderEvery * (this.solo ? SOLO_ORDER_EVERY : 1);
    this.state = 'playing';
    this.addOrder(true, def.recipes[0]);
    if (!def.tutorialOrders) this.addOrder(true);
    this.guide = null;
    this.guideFrom = this.cooks.map((c) => [c.x, c.z]);
    this.guideWalked = false;
    if (def.tutorialOrders) this.updateGuide();
    this.version++;
  }

  /** One player: wake a second cook they can swap to. More players: no partner. */
  private setupSolo(): void {
    for (const c of this.cooks) {
      if (!c.idle) continue;
      c.idle = false;
      if (c.control === 'bot') {
        c.active = this.botsEnabled;
        c.root.visible = c.active;
      }
    }
    this.solo = this.humans === 1;
    if (!this.solo) return;
    const partner = this.cooks.find((c) => c.control === 'bot');
    if (!partner) return;
    partner.idle = true;
    partner.active = true;
    partner.root.visible = true;
  }

  /** Solo: hand control from the current cook to the sleeping one. */
  private swap(cook: Cook): boolean {
    const other = this.cooks.find((c) => c.idle && c.active);
    // Once per tick: the cook we swap to reads the same press later in this tick.
    if (!other || cook.control === 'bot' || this.swappedAt === this.tick) return false;
    this.swappedAt = this.tick;
    other.control = cook.control;
    other.idle = false;
    other.joinTick = cook.joinTick;
    cook.control = 'bot';
    cook.idle = true;
    cook.chopping = false;
    cook.vx = cook.vz = 0;
    this.version++;
    this.play('swap', other);
    this.out.burst(other.x, 1.1, other.z, other.color, 10, 1.4, 2, 0.06);
    return true;
  }

  /** Back to the kitchen picker. */
  toTitle(): void {
    this.clearItems();
    this.guide = null;
    this.weather = 'clear';
    this.pings = [];
    this.combo = this.comboLeft = 0;
    this.lastServe = null;
    for (const c of this.cooks) {
      if (!c.idle) continue;
      c.idle = false;
      c.active = this.botsEnabled;
      c.root.visible = c.active;
    }
    this.level.resetStations(0);
    this.orders = [];
    this.rushLeft = 0;
    this.rushOrders.clear();
    this.state = 'title';
    this.cooks.forEach((c, k) => c.place(...this.level.spawns[k]));
    this.version++;
  }

  /** Give a free seat to a newly joined device. */
  assign(device: DeviceId): Cook | null {
    if (this.cooks.some((c) => c.control === device)) return null;
    const c = this.cooks.find((k) => k.control === 'bot');
    if (!c) return null;
    c.control = device;
    c.active = true;
    c.idle = false;
    c.root.visible = true;
    c.joinTick = this.tick;
    this.version++;
    return c;
  }

  setBots(on: boolean): void {
    this.botsEnabled = on;
    for (const c of this.cooks) {
      if (c.control !== 'bot' || c.idle) continue;
      c.active = on;
      c.root.visible = on;
      c.marker.visible = false;
    }
    this.version++;
  }

  get humans(): number {
    return this.cooks.filter((c) => c.control !== 'bot').length;
  }

  /** One fixed 1/60 s simulation tick. */
  step(dt: number, read: (device: DeviceId, out: ControlState) => ControlState): void {
    this.tick++;
    const playing = this.state === 'playing';
    for (const cook of this.cooks) {
      if (!cook.active) continue;
      const bot = cook.control === 'bot';
      const ctl = cook.idle ? this.still(cook) : bot ? this.botControl(cook, dt) : read(cook.control as DeviceId, cook.ctl);
      if (!playing && !bot) {
        this.menuInput(cook, ctl);
        continue;
      }
      cook.prevX = cook.x;
      cook.prevZ = cook.z;
      if (cook.move(ctl, this.level, dt)) {
        this.play('dash', cook);
        this.out.burst(cook.x, 0.15, cook.z, 0xffffff, 6, 1.6, 1.2, 0.07);
      }
      cook.target = cook.findTarget(this.level);
      cook.chopping = false;
      if (playing && !bot) {
        if (ctl.swap && this.swap(cook)) continue;
        if (ctl.ping) this.ping(cook);
        if (ctl.grab) this.grab(cook);
        if (ctl.use) cook.chopping = this.use(cook, dt);
      }
    }
    separateCooks(this.cooks, this.level);
    if (playing) this.tickRound(dt);
    this.tickPings(dt);
    if (this.toast) {
      this.toast.t -= dt;
      if (this.toast.t <= 0) this.toast = null;
    }
  }

  private menuInput(cook: Cook, ctl: ControlState): void {
    // Ignore the press that joined this player, so joining doesn't also start the round.
    if (this.tick - cook.joinTick < 20) return;
    if (ctl.grab) this.menu.grab = true;
    if (ctl.dash) this.menu.back = true;
    const x = Math.abs(ctl.mx) > 0.6 ? Math.sign(ctl.mx) : 0;
    if (x !== 0 && cook.menuX === 0) this.menu.move = x;
    if (x !== 0 || Math.abs(ctl.mx) < 0.3) cook.menuX = x;
  }

  /** Per rendered frame: interpolation and purely visual animation. */
  render(alpha: number, dt: number, camera: THREE.Camera, time: number): void {
    this.fxTime += dt;
    const puff = this.fxTime > 0.09;
    if (puff) this.fxTime = 0;
    for (const cook of this.cooks) {
      if (!cook.active) {
        cook.marker.visible = false;
        continue;
      }
      cook.render(alpha, dt);
      const t = cook.target;
      const show = t !== null && cook.control !== 'bot' && this.state === 'playing';
      cook.marker.visible = show;
      if (t && show) {
        cook.marker.position.set(t.x, COUNTER_H + 0.012, t.z);
        cook.marker.scale.setScalar(1 + Math.sin(time * 6) * 0.04);
      }
      // Little dust puffs while running (local only: no need to send them).
      if (puff && cook.moving > 0.85 && cook.dashT <= 0 && Math.random() < 0.5) {
        this.fx.burst(cook.root.position.x - cook.dirX * 0.25, 0.06, cook.root.position.z - cook.dirZ * 0.25, 0xe9dcc5, 1, 0.5, 0.6, 0.05, 3);
      }
    }
    for (const it of this.items.values()) {
      if (it.pop <= 0) continue;
      it.pop = Math.max(0, it.pop - dt * 4);
      it.mesh.scale.setScalar(1 + 0.35 * Math.sin(it.pop * Math.PI));
    }
    for (const t of this.level.progressTiles) this.renderStation(t, camera, time, puff);
    // Finished bowls (soup, ramen, pasta, rice) give off a soft wisp of steam, on counters and in hands.
    if (puff) {
      const wisp = (it: Item | null): void => {
        if (!it || it.kind !== 'plate' || !it.soup || it.dirty || Math.random() > 0.25) return;
        it.mesh.getWorldPosition(STEAM_AT);
        this.fx.burst(STEAM_AT.x, STEAM_AT.y + 0.22, STEAM_AT.z, 0xffffff, 1, 0.08, 0.45, 0.028, -0.5);
      };
      for (const t of this.level.tiles) wisp(t.item);
      for (const c of this.cooks) if (c.active) wisp(c.held);
    }
    const gt = this.guide && this.state === 'playing' ? this.level.tiles[this.guide.target] : undefined;
    this.arrow.visible = !!gt;
    if (gt) {
      this.arrow.position.set(gt.x, COUNTER_H + 1.0 + Math.abs(Math.sin(time * 4)) * 0.25, gt.z);
      this.arrow.rotation.y = time * 2;
    }
    // Items on a belt slide toward the next tile.
    for (const t of this.level.beltTiles) {
      const it = t.item;
      if (!it) continue;
      const n = t.next;
      const p = n ? Math.min(1, t.progress) : 0;
      it.mesh.position.set(t.x + (n ? (n.x - t.x) * p : 0), this.level.surfaceY(t), t.z + (n ? (n.z - t.z) * p : 0));
    }
    this.level.animate(time, (t) => {
      const it = t.item;
      if (t.kind === 'oven' && this.def.wood) return t.progress > 0 ? Math.max(0.15, t.progress) : 0;
      if (!it) return 0;
      if (t.kind === 'oven') return it.kind === 'pizza' && !pizzaBurnt(it) ? 1 : 0;
      return potFull(it) && !potBurnt(it) ? 1 : 0;
    });
    if (this.weather === 'rain' && this.state === 'playing' && puff) {
      const { w, h } = this.level;
      for (let k = 0; k < 12; k++) {
        this.fx.burst((Math.random() - 0.5) * w, 3.2, (Math.random() - 0.5) * h, 0x8fc8ff, 1, 0.05, -7, 0.06, 9);
      }
    }
    this.pingSprites.forEach((sp, k) => {
      const p = this.pings.find((q) => q.cook === k);
      const t = p ? this.level.tiles[p.tile] : undefined;
      sp.visible = !!(p && t && this.state === 'playing');
      if (!p || !t) return;
      const mat = sp.material;
      const tex = pingTexture(p.icon, this.cooks[k].color);
      if (mat.map !== tex) {
        mat.map = tex;
        mat.needsUpdate = true;
      }
      const born = Math.min(1, (PING_TIME - p.t) * 6);
      sp.scale.setScalar(1.15 * Math.max(0.05, born) * (1 + Math.sin(time * 8) * 0.05));
      sp.position.set(t.x, COUNTER_H + 1.45 + Math.sin(time * 4 + k) * 0.08, t.z);
      mat.opacity = Math.min(1, p.t * 2);
    });
    // From the burn warning on, a badge pulses over the pot or pizza, faster as it gets closer to burning.
    let w = 0;
    if (this.state === 'playing') {
      for (const t of this.level.progressTiles) {
        if (w >= this.warnSprites.length) break;
        const it = t.item;
        if ((t.kind !== 'stove' && t.kind !== 'oven') || !it || it.cook < 1 || it.burn <= BURN_WARN || it.burn >= 1) continue;
        const sp = this.warnSprites[w++];
        const mat = sp.material;
        if (!mat.map) {
          mat.map = warnTexture();
          mat.needsUpdate = true;
        }
        const k = (it.burn - BURN_WARN) / (1 - BURN_WARN);
        const pulse = Math.abs(Math.sin(time * (4 + k * 8)));
        sp.visible = true;
        sp.scale.setScalar(0.62 + pulse * 0.16);
        sp.position.set(t.x, COUNTER_H + 1.3 + pulse * 0.05, t.z);
        mat.opacity = 0.75 + pulse * 0.25;
      }
    }
    for (; w < this.warnSprites.length; w++) this.warnSprites[w].visible = false;
    this.fx.update(dt);
  }

  private renderStation(t: Tile, camera: THREE.Camera, time: number, puff: boolean): void {
    const bar = t.bar;
    if (!bar) return;
    let value = -1;
    let color = 0x6ee06a;
    const it = t.item;
    if (t.kind === 'board') {
      if (it && it.kind === 'ingredient' && !it.chopped && it.chop > 0) value = it.chop;
    } else if (t.kind === 'stove') {
      if (it && it.kind === 'pot' && potFull(it)) {
        const liquid = it.mesh.userData.liquid as THREE.Mesh | undefined;
        if (liquid && !potBurnt(it)) liquid.position.y = (liquid.userData.baseY as number) + Math.sin(time * 9) * 0.006;
        if (it.cook < 1) {
          value = it.cook;
          color = 0xffb13b;
          if (puff && Math.random() < 0.35) this.fx.burst(t.x, COUNTER_H + 0.45, t.z, 0xffffff, 1, 0.15, 0.6, 0.06, -0.6);
        } else if (it.burn >= 1) {
          if (puff) this.fx.burst(t.x, COUNTER_H + 0.45, t.z, 0x3a3532, 1, 0.2, 0.8, 0.1, -0.8);
        } else if (it.burn > BURN_WARN) {
          value = it.burn;
          color = Math.sin(time * 14) > 0 ? 0xff4b3e : 0xffd23e;
          if (puff && Math.random() < it.burn) this.fx.burst(t.x, COUNTER_H + 0.45, t.z, 0x77706a, 1, 0.2, 0.7, 0.08, -0.7);
        } else if (puff && Math.random() < 0.5) {
          this.fx.burst(t.x, COUNTER_H + 0.45, t.z, 0xffffff, 1, 0.15, 0.7, 0.07, -0.6);
        }
      }
    } else if (t.kind === 'oven' && this.def.wood && this.state === 'playing' && (t.progress <= 0 || !(it && it.kind === 'pizza' && (it.cook < 1 || it.burn > BURN_WARN)))) {
      // The fire gauge, whenever the pizza has nothing more urgent to say.
      value = t.progress;
      color = t.progress < FIRE_LOW && Math.sin(time * 10) > 0 ? 0xff4b3e : 0xff7a2a;
    } else if (t.kind === 'oven') {
      if (it && it.kind === 'pizza') {
        if (it.cook < 1) {
          value = it.cook;
          color = 0xffb13b;
          if (puff && Math.random() < 0.25) this.fx.burst(t.x, COUNTER_H + 0.6, t.z, 0xffffff, 1, 0.1, 0.6, 0.06, -0.6);
        } else if (it.burn >= 1) {
          if (puff) this.fx.burst(t.x, COUNTER_H + 0.6, t.z, 0x3a3532, 1, 0.2, 0.8, 0.1, -0.8);
        } else if (it.burn > BURN_WARN) {
          value = it.burn;
          color = Math.sin(time * 14) > 0 ? 0xff4b3e : 0xffd23e;
          if (puff && Math.random() < it.burn) this.fx.burst(t.x, COUNTER_H + 0.6, t.z, 0x77706a, 1, 0.2, 0.7, 0.08, -0.7);
        }
      }
    } else if (t.kind === 'compost') {
      if (t.progress > 0.01) {
        value = t.progress;
        color = 0x9ccc65;
      }
    } else if (t.kind === 'sink') {
      if (t.progress > 0) {
        value = t.progress;
        color = 0x5fc8ff;
      }
    } else if (t.kind === 'planter') {
      const p = t.plant;
      if (p && p.growth < 1) {
        value = p.growth;
        color = p.water <= 0 ? (Math.sin(time * 8) > 0 ? 0xff9b3e : 0xffd27a) : p.fert ? 0xc6ff4a : 0x6ee06a;
      }
    }
    bar.group.visible = value >= 0;
    if (value >= 0) {
      const v = Math.max(0.02, Math.min(1, value));
      bar.fill.scale.x = v;
      bar.fill.position.x = -0.34 * (1 - v);
      bar.mat.color.setHex(color);
      bar.group.quaternion.copy(camera.quaternion);
    }
  }

  /** A guest left: their cooks become free seats again. */
  release(prefix: string): void {
    for (const c of this.cooks) {
      if (c.control === 'bot' || !c.control.startsWith(prefix)) continue;
      if (c.held) {
        this.destroy(c.held);
        c.held = null;
      }
      c.control = 'bot';
      c.idle = false;
      c.active = this.botsEnabled;
      c.root.visible = c.active;
    }
    this.version++;
  }

  /** Guests don't run the rules; they only count clocks down between host updates. */
  coast(dt: number): void {
    this.tickPings(dt);
    if (this.state === 'playing') {
      this.weatherLeft = Math.max(0, this.weatherLeft - dt);
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      this.comboLeft = Math.max(0, this.comboLeft - dt);
      this.rushLeft = Math.max(0, this.rushLeft - dt);
      for (const o of this.orders) o.time = Math.max(0, o.time - dt);
    }
    if (this.toast) {
      this.toast.t -= dt;
      if (this.toast.t <= 0) this.toast = null;
    }
  }

  // ---- sync (host → guests) ----------------------------------------------

  exportWorld(): WorldMsg {
    const it: ItemWire[] = [];
    const add = (item: Item, where: number) =>
      it.push([
        item.id,
        KIND_CODE.indexOf(item.kind),
        ingCode(item.ingredient),
        item.chopped ? 1 : 0,
        r2(item.chop),
        item.contents.map(ingCode).join(''),
        where,
        ingCode(item.soup),
        item.dirty ? 1 : 0,
        item.count,
        r2(item.cook),
        r2(item.burn),
        r2(item.water),
      ]);
    this.level.tiles.forEach((t, k) => t.item && add(t.item, k));
    this.cooks.forEach((c, k) => c.held && add(c.held, -k - 1));
    const ts: TileWire[] = [];
    for (const t of this.level.tiles) {
      if (t.kind === 'plates' || t.kind === 'return' || t.kind === 'sink' || t.kind === 'planter' || t.kind === 'compost' || t.kind === 'oven') {
        const p = t.plant;
        ts.push([t.index, t.count, t.clean, r2(t.progress), p ? ingCode(p.ing) : '', p ? r2(p.growth) : 0, p ? r2(p.water) : 0, p?.fert ? 1 : 0]);
      }
    }
    return {
      t: 'w',
      v: this.version,
      lv: this.levelIndex,
      st: this.state,
      sc: this.score,
      sv: this.served,
      ex: this.expired,
      bu: this.burnt,
      co: this.composted,
      cb: [this.combo, r2(this.comboLeft), this.bestCombo],
      sf: this.lastServe ? [this.lastServe.seq, this.lastServe.order, this.lastServe.cook, this.lastServe.tile, this.lastServe.pts, this.lastServe.combo] : null,
      we: [this.weather, r2(this.weatherLeft)],
      pg: this.pings.map((p) => [p.seq, p.tile, p.icon, p.cook]),
      ru: [r2(this.rushLeft), this.level.catTile?.index ?? -1, [...this.rushOrders]],
      tl: r2(this.timeLeft),
      rx: this.relaxed ? 1 : 0,
      bots: this.botsEnabled ? 1 : 0,
      or: this.orders.map((o) => [o.id, o.recipe, r2(o.time), o.total]),
      ck: this.cooks.map((c) => [c.control, c.active ? 1 : 0, c.idle ? 1 : 0]),
      gd: this.guide ? [this.guide.step, ingCode(this.guide.ing), this.guide.target] : null,
      it,
      ts,
      to: this.toast ? [this.toast.text, this.toast.good ? 1 : 0, this.toast.seq] : null,
    };
  }

  importWorld(w: WorldMsg): void {
    if (w.lv !== this.levelIndex) this.loadLevel(w.lv);
    this.state = w.st;
    this.score = w.sc;
    this.served = w.sv;
    this.expired = w.ex;
    this.burnt = w.bu;
    this.composted = w.co;
    [this.combo, this.comboLeft, this.bestCombo] = w.cb;
    this.lastServe = w.sf ? { seq: w.sf[0], order: w.sf[1], cook: w.sf[2], tile: w.sf[3], pts: w.sf[4], combo: w.sf[5] } : null;
    this.weather = w.we[0] as Weather;
    this.weatherLeft = w.we[1];
    const known = new Map(this.pings.map((p) => [p.seq, p]));
    this.pings = w.pg.map(([seq, tile, icon, cook]) => known.get(seq) ?? { seq, tile, icon, cook, t: PING_TIME });
    this.timeLeft = w.tl;
    this.rushLeft = w.ru[0];
    this.level.setCat(w.ru[1]);
    this.rushOrders.clear();
    for (const id of w.ru[2]) this.rushOrders.add(id);
    this.relaxed = w.rx === 1;
    this.botsEnabled = w.bots === 1;
    this.orders = w.or.filter(([, r]) => RECIPES[r]).map(([id, recipe, time, total]) => ({ id, recipe, time, total }));
    w.ck.forEach(([control, active, idle], k) => {
      const c = this.cooks[k];
      c.control = control as DeviceId | 'bot';
      c.active = active === 1;
      c.idle = idle === 1;
      c.root.visible = c.active;
    });
    this.guide = w.gd ? { step: w.gd[0] as GuideStep, ing: ingFromCode(w.gd[1]), target: w.gd[2] } : null;
    for (const [index, count, clean, progress, plant, growth, water, fert] of w.ts) {
      const t = this.level.tiles[index];
      if (!t) continue;
      t.count = count;
      t.clean = clean;
      t.progress = progress;
      const ing = ingFromCode(plant);
      t.plant = ing ? { ing, growth, water, fert: fert === 1 } : null;
    }

    const prevTile = this.level.tiles.map((t) => t.item);
    const prevHeld = this.cooks.map((c) => c.held);
    for (const t of this.level.tiles) t.item = null;
    for (const c of this.cooks) c.held = null;
    const seen = new Set<number>();
    for (const [id, kind, ing, chopped, chop, contents, where, soup, dirty, count, cook, burn, water] of w.it) {
      let it = this.items.get(id);
      if (!it) {
        it = createItem(KIND_CODE[kind] ?? 'ingredient', ingFromCode(ing), id);
        this.items.set(id, it);
      }
      seen.add(id);
      it.chop = chop;
      it.chopped = chopped === 1;
      it.contents = ingsFromCodes(contents);
      it.soup = ingFromCode(soup);
      it.dirty = dirty === 1;
      it.count = count;
      it.cook = cook;
      it.burn = burn;
      it.water = water;
      if (refreshItemMesh(it)) it.pop = 1;
      if (where >= 0) {
        const t = this.level.tiles[where];
        if (!t) continue;
        t.item = it;
        if (prevTile[where] !== it) {
          this.level.items.add(it.mesh);
          it.mesh.position.set(t.x, this.level.surfaceY(t), t.z);
          it.pop = 1;
        }
      } else {
        const k = -where - 1;
        const c = this.cooks[k];
        if (!c) continue;
        c.held = it;
        if (prevHeld[k] !== it) {
          c.hold.add(it.mesh);
          it.mesh.position.set(0, 0, 0);
          it.pop = 1;
        }
      }
    }
    for (const [id, it] of this.items) {
      if (seen.has(id)) continue;
      it.mesh.removeFromParent();
      this.items.delete(id);
    }
    if (w.to && w.to[2] !== this.toast?.seq) this.toast = { text: w.to[0], t: 1.6, good: w.to[1] === 1, seq: w.to[2] };
    this.version++;
  }

  /** Values that change every tick (chopping, cooking, washing, growing): two numbers per progress tile. */
  progressWire(): number[] {
    const out: number[] = [];
    for (const t of this.level.progressTiles) {
      const it = t.item;
      if (t.kind === 'board') out.push(it && it.kind === 'ingredient' ? r2(it.chop) : 0, 0);
      else if (t.kind === 'stove') out.push(it && it.kind === 'pot' ? r2(it.cook) : 0, it && it.kind === 'pot' ? r2(it.burn) : 0);
      else if (t.kind === 'oven') out.push(it && it.kind === 'pizza' ? r2(it.cook) : 0, it && it.kind === 'pizza' ? r2(it.burn) : 0);
      else if (t.kind === 'sink') out.push(r2(t.progress), 0);
      else if (t.kind === 'compost') out.push(r2(t.progress), t.count);
      else out.push(t.plant ? r2(t.plant.growth) : 0, t.plant ? r2(t.plant.water) : 0);
    }
    for (const t of this.level.beltTiles) out.push(r2(t.progress));
    for (const t of this.level.progressTiles) if (t.kind === 'oven') out.push(r2(t.progress));
    return out;
  }

  applyProgress(b: number[]): void {
    const n = this.level.progressTiles.length * 2;
    this.level.beltTiles.forEach((t, k) => (t.progress = b[n + k] ?? 0));
    const fires = n + this.level.beltTiles.length;
    this.level.progressTiles.filter((t) => t.kind === 'oven').forEach((t, k) => (t.progress = b[fires + k] ?? 0));
    this.level.progressTiles.forEach((t, k) => {
      const a = b[k * 2] ?? 0;
      const c = b[k * 2 + 1] ?? 0;
      const it = t.item;
      if (t.kind === 'board') {
        if (it && it.kind === 'ingredient' && !it.chopped) it.chop = a;
      } else if (t.kind === 'stove' || t.kind === 'oven') {
        if (it && (it.kind === 'pot' || it.kind === 'pizza')) {
          it.cook = a;
          it.burn = c;
          if (refreshItemMesh(it)) it.pop = 1;
        }
      } else if (t.kind === 'sink') t.progress = a;
      else if (t.kind === 'compost') {
        t.progress = a;
        t.count = c;
      }
      else if (t.plant) {
        t.plant.growth = a;
        t.plant.water = c;
      }
    });
  }

  // ---- rules -------------------------------------------------------------

  private grab(cook: Cook): void {
    const t = cook.target;
    if (!t) return;
    const held = cook.held;
    if (!held) return this.grabEmpty(cook, t);
    if (t.kind === 'oven' && held.kind === 'log') return this.feed(cook, t, held);
    if (held.kind === 'log' && t.kind === 'woodpile') return this.drop(cook, held);
    if (held.kind === 'log' && (t.kind === 'serve' || t.kind === 'compost')) return this.reject(cook, 'Logs are for the oven');
    switch (t.kind) {
      case 'counter':
      case 'board':
      case 'stove':
      case 'oven':
      case 'mat':
      case 'belt': {
        const top = t.item;
        if (!top) {
          if (t.kind === 'mat') {
            if (held.kind === 'ingredient' && isSheet(held.ingredient)) {
              // Laid on the mat, a nori sheet becomes the start of a roll.
              held.kind = 'sushi';
              held.contents = [];
              held.soup = null;
              held.chop = 0;
              refreshItemMesh(held);
              cook.held = null;
              this.putOn(t, held);
              this.play('drop', cook);
              return;
            }
            if (held.kind !== 'sushi') return this.reject(cook, 'Mats are for sushi: start with nori');
          }
          if (t.kind === 'board' && held.kind !== 'ingredient' && !(held.kind === 'pizza' && held.cook === 0)) return this.reject(cook, 'Boards are for chopping');
          if (t.kind === 'board' && held.kind === 'ingredient' && held.ingredient && !onBoard(held.ingredient))
            return this.reject(cook, isSheet(held.ingredient) ? `${ING_NAME[held.ingredient]} goes on a sushi mat` : `${ING_NAME[held.ingredient]} goes straight in a pot`);
          if (t.kind === 'stove' && held.kind !== 'pot') return this.reject(cook, 'Only pots go on the stove');
          if (t.kind === 'oven') {
            if (held.kind === 'ingredient' && rolls(held.ingredient)) return this.reject(cook, `Roll the ${ING_NAME[held.ingredient!].toLowerCase()} on a board first`);
            if (held.kind !== 'pizza') return this.reject(cook, 'Only pizzas go in the oven');
            if (pizzaBurnt(held)) return this.reject(cook, "It's burnt! Compost it");
            if (held.cook >= 1) return this.reject(cook, "It's already baked");
            if (held.contents.length === 0) return this.reject(cook, 'Add a topping first');
          }
          cook.held = null;
          this.putOn(t, held);
          this.play((held.kind === 'pot' && t.kind === 'stove') || t.kind === 'oven' ? 'clank' : 'drop', cook);
          return;
        }
        return this.combine(cook, t, held, top);
      }
      case 'compost':
        return this.compostIt(cook, t, held);
      case 'serve':
        return this.serve(cook, t, held);
      case 'bin':
        return this.binIt(cook, t, held);
      case 'crate':
        if (held.kind === 'ingredient' && !held.chopped && held.ingredient === t.ingredient) return this.drop(cook, held);
        return this.reject(cook, 'That goes in the bin');
      case 'seeds':
        if (held.kind === 'seed') return this.drop(cook, held);
        return this.reject(cook, 'Seeds only');
      case 'plates':
        if (held.kind === 'plate' && !held.dirty && !held.soup && held.contents.length === 0) {
          if (t.count >= 0) t.count++;
          return this.drop(cook, held);
        }
        return this.reject(cook, held.kind === 'plate' && held.dirty ? 'Wash it at the sink first' : 'Clean plates only');
      case 'sink':
        if (held.kind === 'plate' && held.dirty) {
          t.count += held.count;
          this.play('splash', cook);
          this.out.burst(t.x, COUNTER_H + 0.2, t.z, 0x9fdcff, 8, 1.2, 2, 0.05);
          return this.drop(cook, held, true);
        }
        if (held.kind === 'can') {
          held.water = 1;
          this.version++;
          this.play('water', cook);
          this.out.burst(t.x, COUNTER_H + 0.3, t.z, 0x9fdcff, 6, 0.8, 1.5, 0.04);
          return this.say('Watering can full', true);
        }
        return this.reject(cook, 'Only dirty plates go in the sink');
      case 'planter':
        return this.plantAction(cook, t, held);
      case 'return':
        return this.reject(cook, 'Dirty plates come back here');
      default:
        return;
    }
  }

  private feed(cook: Cook, oven: Tile, log: Item): void {
    if (oven.progress > 0.85) return this.reject(cook, 'The fire is high already');
    oven.progress = 1;
    this.drop(cook, log, true);
    this.play('clank', cook);
    this.out.burst(oven.x, COUNTER_H + 0.4, oven.z, 0xff8a3a, 10, 0.8, 1.4, 0.06);
  }

  private grabEmpty(cook: Cook, t: Tile): void {
    switch (t.kind) {
      case 'woodpile':
        this.give(cook, this.spawn('log', null));
        this.play('pickup', cook);
        return;
      case 'compost':
        if (t.count <= 0) return this.reject(cook, t.progress > 0 ? 'Not enough scraps yet' : 'Scraps go in here');
        t.count--;
        this.give(cook, this.spawn('fert', null));
        this.play('pickup', cook);
        return;
      case 'crate':
        if (!t.ingredient) return;
        this.give(cook, this.spawn('ingredient', t.ingredient));
        this.play('pickup', cook);
        this.out.burst(t.x, COUNTER_H + 0.3, t.z, ING_COLOR[t.ingredient], 5, 1.2, 1.5, 0.05);
        return;
      case 'seeds':
        this.give(cook, this.spawn('seed', t.ingredient ?? 'carrot'));
        this.play('pickup', cook);
        return;
      case 'plates':
        if (t.count === 0) return this.reject(cook, 'No clean plates. Wash some!');
        if (t.count > 0) t.count--;
        this.give(cook, this.spawn('plate', null));
        this.play('pickup', cook);
        return;
      case 'return':
        if (t.count <= 0) return;
        {
          const stack = this.spawn('plate', null);
          stack.dirty = true;
          stack.count = t.count;
          refreshItemMesh(stack);
          t.count = 0;
          this.give(cook, stack);
          this.play('clink', cook);
        }
        return;
      case 'sink':
        if (t.clean > 0) {
          t.clean--;
          this.give(cook, this.spawn('plate', null));
          this.play('pickup', cook);
        } else if (t.count > 0) this.say('Hold Chop to wash', false);
        return;
      case 'planter': {
        const p = t.plant;
        if (!p) return;
        if (p.growth < 1) return this.reject(cook, p.water > 0 ? 'Not ripe yet' : 'It needs water!');
        t.plant = null;
        this.give(cook, this.spawn('ingredient', p.ing));
        this.play('harvest', cook);
        this.out.burst(t.x, COUNTER_H + 0.4, t.z, ING_COLOR[p.ing], 6, 1.2, 2, 0.05);
        this.out.burst(t.x, COUNTER_H + 0.2, t.z, 0x8a6243, 10, 1.4, 2, 0.05);
        return;
      }
      default:
        if (t.item) {
          const it = t.item;
          t.item = null;
          this.give(cook, it);
          this.play('pickup', cook);
        }
    }
  }

  private plantAction(cook: Cook, t: Tile, held: Item): void {
    if (held.kind === 'seed' && held.ingredient) {
      if (t.plant) return this.reject(cook, 'Something is already growing');
      t.plant = { ing: held.ingredient, growth: 0, water: 0, fert: false };
      this.play('plant', cook);
      this.out.burst(t.x, COUNTER_H + 0.1, t.z, 0x8a6243, 8, 1, 1.5, 0.05);
      this.drop(cook, held, true);
      return this.say('Planted! Now water it', true);
    }
    if (held.kind === 'can') {
      if (!t.plant) return this.reject(cook, 'Plant a seed first');
      if (held.water < 0.05) return this.reject(cook, 'The can is empty. Fill it at a sink');
      t.plant.water = 1;
      held.water = Math.max(0, held.water - 0.34);
      this.version++;
      this.play('water', cook);
      this.out.burst(t.x, COUNTER_H + 0.35, t.z, 0x5fc8ff, 12, 0.9, 0.5, 0.045);
      return;
    }
    if (held.kind === 'fert') {
      if (!t.plant) return this.reject(cook, 'Plant a seed first');
      if (t.plant.fert) return this.reject(cook, 'Already fertilised');
      if (t.plant.growth >= 1) return this.reject(cook, "It's ripe already. Harvest it!");
      t.plant.fert = true;
      this.play('plant', cook);
      this.out.burst(t.x, COUNTER_H + 0.2, t.z, 0xd8b27a, 12, 1.1, 1.8, 0.04);
      this.drop(cook, held, true);
      return this.say('Fertilised! It grows twice as fast', true);
    }
    return this.reject(cook, 'Planters take seeds, water and fertiliser');
  }

  /** Scraps, mistakes and burnt food become fertiliser: every 3 make a bag (+5 points). */
  private compostIt(cook: Cook, t: Tile, held: Item): void {
    let pts = 1;
    if (held.kind === 'ingredient' || held.kind === 'seed') {
      this.drop(cook, held, true);
    } else if (held.kind === 'pizza' || held.kind === 'sushi') {
      pts = held.kind === 'pizza' && pizzaBurnt(held) ? 2 : 1;
      this.drop(cook, held, true);
    } else if (held.kind === 'pot') {
      if (held.contents.length === 0) return this.reject(cook, 'The pot is empty');
      pts = potBurnt(held) ? 2 : 1;
      held.contents = [];
      held.cook = held.burn = 0;
      refreshItemMesh(held);
      held.pop = 1;
    } else if (held.kind === 'plate' && !held.dirty && (held.soup || held.contents.length > 0)) {
      held.contents = [];
      held.soup = null;
      refreshItemMesh(held);
      held.pop = 1;
    } else {
      return this.reject(cook, held.kind === 'plate' ? 'Plates go back, not in the compost' : 'Only food scraps compost');
    }
    this.version++;
    this.play('plant', cook);
    this.out.burst(t.x, COUNTER_H + 0.3, t.z, 0x6b4a2e, 8, 1, 1.5, 0.05);
    t.progress += pts / COMPOST_PER_BAG;
    while (t.progress >= 1 - 1e-6) {
      if (t.count >= MAX_BAGS) {
        t.progress = 0.99;
        return this.say('The compost is full. Use the fertiliser!', false);
      }
      t.progress = Math.max(0, t.progress - 1);
      t.count++;
      this.composted++;
      this.score += BAG_POINTS;
      this.play('ripe', cook);
      this.out.burst(t.x, COUNTER_H + 0.5, t.z, 0x9ccc65, 14, 1.2, 2.4, 0.06);
      this.say(`Fertiliser ready! +${BAG_POINTS}`, true);
    }
  }

  /** Put two things together: food on a plate, veg in a pot, soup on a plate, dirty plates on a stack. */
  private combine(cook: Cook, t: Tile, held: Item, top: Item): void {
    if (canFill(top, held)) {
      addTopping(top, held);
      this.drop(cook, held, true);
      this.version++;
      this.play('plop', cook);
      return;
    }
    if (canFill(held, top)) {
      addTopping(held, top);
      this.takeFrom(t, top);
      this.play('plop', cook);
      return;
    }
    if (canRice(held, top) || canRice(top, held)) {
      const pot = held.kind === 'pot' ? held : top;
      const roll = held.kind === 'pot' ? top : held;
      roll.soup = pot.contents[0];
      pot.contents = [];
      pot.cook = pot.burn = 0;
      refreshItemMesh(roll);
      refreshItemMesh(pot);
      roll.pop = pot.pop = 1;
      this.version++;
      this.play('pour', cook);
      return;
    }
    if (canTop(top, held)) {
      addTopping(top, held);
      this.drop(cook, held, true);
      this.version++;
      this.play('plop', cook);
      return;
    }
    if (canTop(held, top)) {
      addTopping(held, top);
      this.takeFrom(t, top);
      this.play('plop', cook);
      return;
    }
    if (canPlate(top, held)) {
      addToPlate(top, held);
      this.drop(cook, held, true);
      return;
    }
    if (canPlate(held, top)) {
      addToPlate(held, top);
      this.takeFrom(t, top);
      this.play('pickup', cook);
      return;
    }
    if (canPot(top, held)) {
      this.addToPot(top, held, t);
      this.drop(cook, held, true);
      this.play('plop', cook);
      return;
    }
    if (canPot(held, top)) {
      this.addToPot(held, top, t);
      this.takeFrom(t, top);
      this.play('plop', cook);
      return;
    }
    if (canPour(held, top) || canPour(top, held)) {
      const pot = held.kind === 'pot' ? held : top;
      const plate = held.kind === 'pot' ? top : held;
      plate.soup = pot.contents[0];
      pot.contents = [];
      pot.cook = pot.burn = 0;
      refreshItemMesh(plate);
      refreshItemMesh(pot);
      plate.pop = pot.pop = 1;
      this.version++;
      this.play('pour', cook);
      this.out.burst(t.x, COUNTER_H + 0.4, t.z, 0xffffff, 6, 0.5, 1, 0.06);
      return;
    }
    if (held.kind === 'plate' && held.dirty && top.kind === 'plate' && top.dirty) {
      top.count += held.count;
      refreshItemMesh(top);
      top.pop = 1;
      this.drop(cook, held, true);
      this.play('clink', cook);
      return;
    }
    return this.reject(cook, this.whyNot(held, top));
  }

  private whyNot(a: Item, b: Item): string {
    const ing = a.kind === 'ingredient' ? a : b.kind === 'ingredient' ? b : null;
    const plate = a.kind === 'plate' ? a : b.kind === 'plate' ? b : null;
    const pot = a.kind === 'pot' ? a : b.kind === 'pot' ? b : null;
    const pizza = a.kind === 'pizza' ? a : b.kind === 'pizza' ? b : null;
    const roll = a.kind === 'sushi' ? a : b.kind === 'sushi' ? b : null;
    const name = ing?.ingredient ? ING_NAME[ing.ingredient] : '';
    if (roll && plate) return 'Sushi is served as it is';
    if (roll && roll.chopped) return "It's already rolled";
    if (roll && pot) {
      const inside = pot.contents[0];
      if (!inside) return 'The pot is empty';
      if (!canUse(inside, 'sushi')) return `${ING_NAME[inside]} doesn't go in sushi`;
      if (roll.soup) return 'It already has rice';
      if (!potDone(pot)) return `The ${ING_NAME[inside].toLowerCase()} isn't ready`;
      return "It's burnt! Bin it";
    }
    if (pizza && plate) return 'Pizzas are served as they are';
    const lower = name.toLowerCase();
    if (ing && rolls(ing.ingredient)) return `Roll the ${lower} on a board first`;
    if (ing && boils(ing.ingredient) && plate) return `Boil the ${lower} in a pot first`;
    if (ing && isSheet(ing.ingredient)) return `${name} goes on a sushi mat`;
    if (ing && !ing.chopped && !boils(ing.ingredient) && (plate || pot || pizza || roll)) return 'Chop it first';
    if (ing && roll) {
      if (ing.ingredient && !canUse(ing.ingredient, 'sushi')) return `${name} doesn't go in sushi`;
      if (ing.ingredient && roll.contents.includes(ing.ingredient)) return `It already has ${lower}`;
      return 'No more room in that roll';
    }
    if (ing && pizza) {
      if (pizza.cook > 0) return "It's already in the oven";
      if (ing.ingredient && !canUse(ing.ingredient, 'pizza')) return `${name} doesn't go on pizza`;
      if (ing.ingredient && pizza.contents.includes(ing.ingredient)) return `It already has ${name.toLowerCase()}`;
      return 'No more room on that pizza';
    }
    if (ing && plate) {
      if (plate.dirty) return 'Wash the plate first';
      if (plate.soup && isBowl(plate.soup)) {
        const dish = bowlName(plate.soup);
        if (ing.ingredient && !canUse(ing.ingredient, ING[plate.soup].bowl!)) return `${name} doesn't go on ${dish}`;
        if (ing.ingredient && plate.contents.includes(ing.ingredient)) return `It already has ${lower}`;
        return `That ${dish} has enough toppings`;
      }
      if (plate.soup) return 'That plate has soup on it';
      if (ing.ingredient && !canUse(ing.ingredient, 'salad')) return `${name} doesn't go in a salad`;
      return 'That plate is full';
    }
    if (ing && pot) {
      if (potBurnt(pot)) return "It's burnt! Bin it";
      if (ing.ingredient && !canUse(ing.ingredient, 'pot')) return `${name} doesn't go in a pot`;
      if (potFull(pot)) return 'The pot is full';
      return 'One kind per pot';
    }
    if (pot && plate) {
      if (plate.dirty) return 'Wash the plate first';
      if (potBurnt(pot)) return "It's burnt! Bin it";
      if (!potFull(pot)) return 'Soup needs 3 chopped veg';
      if (!potDone(pot) && boils(pot.contents[0])) return `The ${ING_NAME[pot.contents[0]].toLowerCase()} isn't ready`;
      if (!potDone(pot)) return "The soup isn't ready";
      return 'Use an empty plate';
    }
    return 'No room there';
  }

  private addToPot(pot: Item, ing: Item, t: Tile): void {
    if (!ing.ingredient) return;
    pot.contents.push(ing.ingredient);
    refreshItemMesh(pot);
    pot.pop = 1;
    this.version++;
    this.out.burst(t.x, COUNTER_H + 0.45, t.z, ING_COLOR[ing.ingredient], 5, 0.8, 1.5, 0.04);
  }

  /** Held Chop/Use: chop on a board, wash at a sink. Returns true while working. */
  private use(cook: Cook, dt: number): boolean {
    const t = cook.target;
    if (!t || cook.held) return false;
    if (t.kind === 'board') {
      const it = t.item;
      if (!it || it.kind !== 'ingredient' || it.chopped || !it.ingredient || !onBoard(it.ingredient)) return false;
      it.chop += dt / CHOP_TIME;
      cook.chopTick -= dt;
      if (cook.chopTick <= 0) {
        cook.chopTick = 0.16;
        this.play('chop', cook);
        this.out.burst(t.x, COUNTER_H + 0.15, t.z, ING_COLOR[it.ingredient], 2, 0.8, 1.6, 0.035);
      }
      if (it.chop >= 1) {
        it.chop = 1;
        it.chopped = true;
        if (rolls(it.ingredient)) {
          // Rolled out: the dough becomes a pizza base, ready for toppings.
          it.kind = 'pizza';
          it.contents = [];
          it.cook = it.burn = 0;
          this.say('Pizza base! Add toppings', true);
        }
        refreshItemMesh(it);
        it.pop = 1;
        this.version++;
        this.play('chopDone', cook);
        this.out.burst(t.x, COUNTER_H + 0.2, t.z, ING_COLOR[it.ingredient], 10, 1.4, 2, 0.045);
      }
      return true;
    }
    if (t.kind === 'mat') {
      const it = t.item;
      if (!it || it.kind !== 'sushi' || it.chopped) return false;
      if (!it.soup) {
        this.say('Add cooked rice first', false);
        return false;
      }
      if (it.contents.length === 0) {
        this.say('Add a filling first', false);
        return false;
      }
      it.chop += dt / ROLL_TIME;
      cook.chopTick -= dt;
      if (cook.chopTick <= 0) {
        cook.chopTick = 0.3;
        this.play('wash', cook);
      }
      if (it.chop >= 1) {
        it.chop = 1;
        it.chopped = true;
        refreshItemMesh(it);
        it.pop = 1;
        this.version++;
        this.play('chopDone', cook);
        this.out.burst(t.x, COUNTER_H + 0.2, t.z, 0xfbf8f0, 10, 1.2, 2, 0.045);
      }
      return true;
    }
    if (t.kind === 'sink' && t.count > 0) {
      t.progress += dt / WASH_TIME;
      cook.chopTick -= dt;
      if (cook.chopTick <= 0) {
        cook.chopTick = 0.3;
        this.play('wash', cook);
        this.out.burst(t.x, COUNTER_H + 0.15, t.z, 0xbfe9ff, 3, 0.9, 1.8, 0.04);
      }
      if (t.progress >= 1) {
        t.progress = 0;
        t.count--;
        t.clean++;
        this.version++;
        this.play('clink', cook);
      }
      return true;
    }
    return false;
  }

  private serve(cook: Cook, t: Tile, held: Item): void {
    if (held.kind === 'pot') return this.reject(cook, 'Pour it onto a plate first');
    if (held.kind === 'pizza') {
      if (pizzaBurnt(held)) return this.reject(cook, "It's burnt! Compost it");
      if (held.cook < 1) return this.reject(cook, 'Bake it in the oven first');
    } else if (held.kind === 'sushi') {
      if (!held.chopped) return this.reject(cook, 'Roll it on the mat first');
    } else {
      if (held.kind !== 'plate') return this.reject(cook, 'Put the food on a plate');
      if (held.dirty) return this.reject(cook, "Customers don't want dirty plates");
      if (!held.soup && held.contents.length === 0) return this.reject(cook, 'The plate is empty');
    }
    const key = held.kind === 'pizza' ? pizzaKey(held) : held.kind === 'sushi' ? sushiKey(held) : plateKey(held);
    // Rush orders are filled first, then the one closest to running out.
    let best = -1;
    const rank = (o: Order): number => (this.rushOrders.has(o.id) ? 0 : 1e4) + o.time;
    this.orders.forEach((o, k) => {
      if (recipeKey(RECIPES[o.recipe]) === key && (best < 0 || rank(o) < rank(this.orders[best]))) best = k;
    });
    if (best < 0) return this.reject(cook, 'Nobody ordered that');
    const o = this.orders[best];
    const tip = Math.round((10 * o.time) / o.total);
    // Combo: another order within COMBO_WINDOW seconds of the last one adds a step (up to ×4), each worth a tip.
    this.combo = this.comboLeft > 0 ? Math.min(COMBO_MAX, this.combo + 1) : 1;
    this.comboLeft = COMBO_WINDOW;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const bonus = comboBonus(this.combo);
    const pts = RECIPES[o.recipe].points + tip + bonus;
    this.orders.splice(best, 1);
    this.score += pts;
    this.served++;
    this.version++;
    this.lastServe = { seq: ++this.serveSeq, order: o.id, cook: cook.index, tile: t.index, pts, combo: this.combo };
    this.drop(cook, held, true);
    if (this.def.dirtyPlates && held.kind === 'plate') this.returns.push(RETURN_DELAY);
    this.play('serve', cook);
    if (this.combo > 1) this.out.sound('combo', 0);
    this.out.burst(t.x, COUNTER_H + 0.4, t.z, 0xffd54a, 24, 2.6, 3, 0.07);
    this.say(`Served! +${pts}${this.combo > 1 ? ` · Combo ×${this.combo}!` : tip >= 7 ? ' Speedy!' : ''}`, true);
    if (this.orders.length === 0) this.nextOrderIn = Math.min(this.nextOrderIn, 2);
    if (this.rushOrders.delete(o.id) && this.rushOrders.size === 0) {
      const extra = this.def.rush!.bonus;
      this.score += extra;
      this.endRush();
      this.say(`Rush cleared! +${extra}`, true);
      this.out.sound('combo', 0);
    }
  }

  /** The dinner bell: a warning, a burst of orders, and a cat in one of the doorways. */
  private tickRush(dt: number): void {
    const rush = this.def.rush!;
    const window = rush.window + (this.solo ? SOLO_RUSH_EXTRA : 0);
    const before = this.nextRushIn;
    this.nextRushIn -= dt;
    if (this.rushLeft > 0) {
      this.napCat();
      this.rushLeft -= dt;
      if (this.rushLeft <= 0) this.endRush();
      return;
    }
    // No bell when the round ends before the rush would.
    if (before > RUSH_WARNING && this.nextRushIn <= RUSH_WARNING && this.timeLeft >= window + RUSH_WARNING) {
      this.say('The dinner bell is about to ring…', false);
      this.out.sound('tick', 0);
    }
    if (this.nextRushIn > 0) return;
    this.nextRushIn = rush.every;
    if (this.timeLeft < window - 0.5) return;
    this.rushLeft = window;
    for (let k = 0; k < rush.count; k++) {
      this.rushOrders.add(this.orderSeq);
      this.addOrder(true);
    }
    this.rushCount++;
    this.out.sound('ding', 0);
    this.say(`Dinner rush! Clear ${rush.count} orders for +${rush.bonus}`, true);
    this.napCat();
  }

  /** The cat lies down once its doorway is free of cooks. */
  private napCat(): void {
    if (this.level.catTile) return;
    const doors = this.def.rush!.catDoors;
    const [i, j] = doors[(this.rushCount - 1) % doors.length];
    const t = this.level.tile(i, j);
    if (!t || this.cooks.some((c) => c.active && Math.abs(c.x - t.x) < 0.9 && Math.abs(c.z - t.z) < 0.9)) return;
    this.level.setCat(t.index);
    this.version++;
  }

  private endRush(): void {
    this.rushLeft = 0;
    this.rushOrders.clear();
    this.level.setCat(-1);
    this.version++;
  }

  private binIt(cook: Cook, t: Tile, held: Item): void {
    if (held.kind === 'plate') {
      if (held.dirty) return this.reject(cook, 'Wash it at the sink');
      if (!held.soup && held.contents.length === 0) return this.reject(cook, 'Keep the plates!');
      held.contents = [];
      held.soup = null;
      refreshItemMesh(held);
      held.pop = 1;
      this.version++;
    } else if (held.kind === 'pot') {
      if (held.contents.length === 0) return this.reject(cook, 'The pot is already empty');
      held.contents = [];
      held.cook = held.burn = 0;
      refreshItemMesh(held);
      held.pop = 1;
      this.version++;
    } else if (held.kind === 'can') {
      return this.reject(cook, 'You need that!');
    } else {
      this.destroy(held);
      cook.held = null;
    }
    this.play('bin', cook);
    this.out.burst(t.x, 0.9, t.z, 0x6b6f7a, 8, 1, 1.2, 0.05);
  }

  private tickRound(dt: number): void {
    const tutorial = this.def.tutorialOrders;
    if (!tutorial) this.timeLeft -= dt;
    if (this.comboLeft > 0) {
      this.comboLeft -= dt;
      if (this.comboLeft <= 0) {
        // Too slow: the combo breaks.
        this.comboLeft = 0;
        this.combo = 0;
        this.version++;
      }
    }
    if (this.def.weather) this.tickWeather(dt);
    if (this.def.rush) this.tickRush(dt);
    if (this.level.beltTiles.length) this.tickBelts(dt);
    for (const t of this.level.progressTiles) {
      if (t.kind === 'stove') this.tickStove(t, dt);
      else if (t.kind === 'oven') this.tickOven(t, dt);
      else if (t.kind === 'planter' && t.plant) this.tickPlant(t, dt);
    }
    for (let k = this.returns.length - 1; k >= 0; k--) {
      this.returns[k] -= dt;
      if (this.returns[k] > 0) continue;
      this.returns.splice(k, 1);
      const ret = this.level.tiles.find((x) => x.kind === 'return');
      if (ret) {
        ret.count++;
        this.version++;
        this.out.sound('clink', (ret.x / (this.level.w / 2)) * 0.7);
      }
    }
    for (let k = this.orders.length - 1; k >= 0; k--) {
      const o = this.orders[k];
      if (tutorial) continue;
      o.time -= dt;
      if (o.time > 0) continue;
      this.orders.splice(k, 1);
      this.score = Math.max(0, this.score - 10);
      this.expired++;
      this.version++;
      this.out.sound('expire', 0);
      this.say('Order expired −10', false);
    }
    // Training: the next order follows shortly after the last one is served.
    if (tutorial && this.orders.length === 0) this.nextOrderIn = Math.min(this.nextOrderIn, 1.5);
    this.nextOrderIn -= dt;
    if (this.nextOrderIn <= 0) {
      // The bell's own orders are enough while a rush is on.
      const bellDue = !!this.def.rush && this.nextRushIn < 1;
      if (this.rushLeft <= 0 && !bellDue && this.orders.length < this.def.maxOrders && (!tutorial || this.orderSeq <= tutorial.length)) this.addOrder(false);
      this.nextOrderIn = this.def.orderEvery * (this.solo ? SOLO_ORDER_EVERY : 1);
    }
    if (tutorial) {
      this.updateGuide();
      if (this.served >= tutorial.length) this.timeLeft = 0;
    }
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.state = 'over';
      this.version++;
      this.out.sound('end', 0);
    }
  }

  private tickStove(t: Tile, dt: number): void {
    const pot = t.item;
    if (!pot || pot.kind !== 'pot' || !potFull(pot) || potBurnt(pot)) return;
    const pan = (t.x / (this.level.w / 2)) * 0.7;
    let timer = (this.timers.get(t.index) ?? 0) - dt;
    if (pot.cook < 1) {
      pot.cook = Math.min(1, pot.cook + dt / COOK_TIME);
      if (timer <= 0) {
        timer = 1.1;
        this.out.sound('bubble', pan);
      }
      if (pot.cook >= 1) {
        refreshItemMesh(pot);
        pot.pop = 1;
        this.version++;
        this.out.sound('ding', pan);
        this.out.burst(t.x, COUNTER_H + 0.5, t.z, 0xffffff, 10, 0.8, 1.2, 0.07, -0.6);
      }
    } else {
      pot.burn = Math.min(1, pot.burn + dt / BURN_TIME);
      if (pot.burn > BURN_WARN && timer <= 0) {
        timer = tickGap(pot.burn);
        this.out.sound('tick', pan);
      }
      if (pot.burn >= 1) {
        refreshItemMesh(pot);
        pot.pop = 1;
        this.burnt++;
        this.version++;
        this.out.sound('burnt', pan);
        this.out.burst(t.x, COUNTER_H + 0.5, t.z, 0x2a2522, 18, 0.9, 1.2, 0.12, -0.8);
        this.say('The soup burnt! Bin it', false);
      }
    }
    this.timers.set(t.index, timer);
  }

  private tickOven(t: Tile, dt: number): void {
    if (this.def.wood) {
      // A cold oven stops baking; nothing is lost.
      if (t.progress <= 0) return;
      const slow = (this.solo ? SOLO_FIRE : 1) * (this.relaxed ? RELAXED_TIME : 1);
      t.progress = Math.max(0, t.progress - dt / (FIRE_TIME * slow));
      if (t.progress === 0) {
        this.version++;
        this.out.sound('expire', (t.x / (this.level.w / 2)) * 0.7);
        this.say('An oven went cold! Add a log', false);
      }
    }
    const pz = t.item;
    if (!pz || pz.kind !== 'pizza' || pizzaBurnt(pz)) return;
    const pan = (t.x / (this.level.w / 2)) * 0.7;
    let timer = (this.timers.get(t.index) ?? 0) - dt;
    if (pz.cook < 1) {
      pz.cook = Math.min(1, pz.cook + dt / BAKE_TIME);
      if (pz.cook >= 1) {
        refreshItemMesh(pz);
        pz.pop = 1;
        this.version++;
        this.out.sound('ding', pan);
        this.out.burst(t.x, COUNTER_H + 0.5, t.z, 0xffe0a0, 10, 0.8, 1.2, 0.06, -0.6);
      }
    } else {
      pz.burn = Math.min(1, pz.burn + dt / PIZZA_BURN_TIME);
      if (pz.burn > BURN_WARN && timer <= 0) {
        timer = tickGap(pz.burn);
        this.out.sound('tick', pan);
      }
      if (pz.burn >= 1) {
        refreshItemMesh(pz);
        pz.pop = 1;
        this.burnt++;
        this.version++;
        this.out.sound('burnt', pan);
        this.out.burst(t.x, COUNTER_H + 0.5, t.z, 0x2a2522, 18, 0.9, 1.2, 0.12, -0.8);
        this.say('The pizza burnt! Compost it', false);
      }
    }
    this.timers.set(t.index, timer);
  }

  /** Belts carry what is on them one tile every BELT_TIME, front of the line first; a queue moves together. */
  private tickBelts(dt: number): void {
    const moved = new Set<Item>();
    for (const t of this.level.beltTiles) {
      const it = t.item;
      const next = t.next;
      if (!it || !next || moved.has(it)) continue;
      if (next.item) {
        // Queue up behind the item in front, never past it.
        t.progress = Math.min(t.progress + dt / BELT_TIME, next.kind === 'belt' ? next.progress : 0);
        continue;
      }
      t.progress += dt / BELT_TIME;
      if (t.progress < 1) continue;
      t.item = null;
      t.progress = 0;
      this.putOn(next, it);
      it.pop = 0;
      moved.add(it);
    }
  }

  /** Rain waters every planter; a heatwave dries the soil 3 times faster. */
  private tickWeather(dt: number): void {
    if (this.weather === 'clear') {
      this.nextWeatherIn -= dt;
      if (this.nextWeatherIn > 0 || this.timeLeft < 20) return;
      this.weather = Math.random() < 0.5 ? 'rain' : 'heat';
      this.weatherLeft = WEATHER_TIME;
      this.version++;
      this.out.sound(this.weather === 'rain' ? 'rain' : 'heat', 0);
      this.say(this.weather === 'rain' ? 'Rain! The planters water themselves' : 'Heatwave! The soil dries fast', this.weather === 'rain');
      return;
    }
    this.weatherLeft -= dt;
    if (this.weatherLeft > 0) return;
    this.weather = 'clear';
    this.weatherLeft = 0;
    this.nextWeatherIn = 35 + Math.random() * 15;
    this.version++;
  }

  /** For tests and the weather preview: start a weather event now. */
  forceWeather(w: Weather): void {
    this.weather = w;
    this.weatherLeft = w === 'clear' ? 0 : WEATHER_TIME;
    this.version++;
  }

  private tickPlant(t: Tile, dt: number): void {
    const p = t.plant!;
    if (this.weather === 'rain') p.water = 1;
    if (p.water > 0) {
      const drying = this.weather === 'rain' ? 0 : (p.fert ? 0.5 : 1) * (this.weather === 'heat' ? HEAT_DRYING : 1);
      p.water = Math.max(0, p.water - (dt / DRY_TIME) * drying);
      if (p.growth < 1) {
        p.growth = Math.min(1, p.growth + (dt / GROW_TIME) * (p.fert ? 2 : 1));
        if (p.growth >= 1) {
          this.version++;
          this.out.sound('ripe', (t.x / (this.level.w / 2)) * 0.7);
          this.out.burst(t.x, COUNTER_H + 0.4, t.z, 0xf28c28, 10, 1, 2, 0.05);
        }
      }
    }
  }

  private addOrder(quiet: boolean, recipe?: string): void {
    const list = this.def.recipes;
    const seq = this.def.tutorialOrders;
    const id = seq ? seq[Math.min(this.orderSeq - 1, seq.length - 1)] : (recipe ?? list[Math.floor(Math.random() * list.length)]);
    const total = this.def.orderTime + RECIPES[id].extraTime + (this.solo ? SOLO_EXTRA_TIME : 0);
    this.orders.push({ id: this.orderSeq++, recipe: id, time: total, total });
    this.version++;
    if (!quiet) this.out.sound('order', 0);
  }

  private still(cook: Cook): ControlState {
    const out = cook.ctl;
    out.mx = out.mz = 0;
    out.grab = out.use = out.dash = out.swap = out.ping = false;
    return out;
  }

  /** A quick callout: an icon over what the cook is facing, saying what is needed there. */
  private ping(cook: Cook): void {
    const old = this.pings.find((p) => p.cook === cook.index);
    if (old && old.t > PING_TIME - 0.4) return;
    let t = cook.target;
    if (!t) {
      const i = Math.round(cook.x + (this.level.w - 1) / 2);
      const j = Math.round(cook.z + (this.level.h - 1) / 2);
      t = this.level.tile(i, j);
    }
    if (!t) return;
    this.pings = this.pings.filter((p) => p.cook !== cook.index);
    this.pings.push({ seq: ++this.pingSeq, tile: t.index, icon: this.pingIcon(t), cook: cook.index, t: PING_TIME });
    this.version++;
    this.play('ping', cook);
  }

  private pingIcon(t: Tile): string {
    const it = t.item;
    switch (t.kind) {
      case 'crate':
        return t.ingredient ? ICON[t.ingredient] : '❗';
      case 'seeds':
        return '🌱';
      case 'planter': {
        const p = t.plant;
        if (!p) return '🌱';
        if (p.growth >= 1) return '🧺';
        return p.water <= 0 ? '💧' : '⏳';
      }
      case 'stove':
      case 'oven':
        if (it && (potBurnt(it) || pizzaBurnt(it))) return '🗑️';
        if (it && it.burn > BURN_WARN) return '🔥';
        if (it && it.cook >= 1) return '🍽️';
        return t.kind === 'oven' ? '🍕' : '🍲';
      case 'serve':
      case 'plates':
        return '🍽️';
      case 'return':
      case 'sink':
        return '🧽';
      case 'compost':
        return '♻️';
      case 'woodpile':
        return '🪵';
      case 'mat':
        return '🍣';
      case 'board':
        return '🔪';
      case 'bin':
        return '🗑️';
      default:
        if (it?.kind === 'ingredient' && it.ingredient) return ICON[it.ingredient];
        if (it?.kind === 'pizza') return '🍕';
        if (it?.kind === 'sushi') return '🍣';
        if (it?.kind === 'plate') return '🍽️';
        return '❗';
    }
  }

  private tickPings(dt: number): void {
    if (this.pings.length === 0) return;
    for (const p of this.pings) p.t -= dt;
    const before = this.pings.length;
    this.pings = this.pings.filter((p) => p.t > 0);
    if (this.pings.length !== before) this.version++;
  }

  /**
   * Training: work out the next step from what is in the kitchen right now,
   * so the hints follow the players whatever order they do things in.
   */
  private updateGuide(): void {
    const order = this.orders[0];
    if (!order) {
      if (this.guide) {
        this.guide = null;
        this.version++;
      }
      return;
    }
    const recipe = RECIPES[order.recipe];
    const key = recipeKey(recipe);
    const tiles = this.level.tiles;
    const where: { item: Item; tile: Tile | null }[] = [];
    for (const t of tiles) if (t.item) where.push({ item: t.item, tile: t });
    for (const c of this.cooks) if (c.held) where.push({ item: c.held, tile: null });
    const humanHolds = (f: (it: Item) => boolean) => this.cooks.some((c) => c.control !== 'bot' && c.held && f(c.held));
    const first = (kind: string, f: (t: Tile) => boolean = () => true) => tiles.find((t) => t.kind === kind && f(t));
    let g: Guide;
    if (!this.guideWalked) {
      this.guideWalked = this.cooks.some(
        (c, k) => c.control !== 'bot' && (!!c.held || Math.hypot(c.x - (this.guideFrom[k]?.[0] ?? c.x), c.z - (this.guideFrom[k]?.[1] ?? c.z)) > GUIDE_WALK),
      );
    }
    const plate = where.find((w) => w.item.kind === 'plate');
    const chopped = where.find((w) => w.item.kind === 'ingredient' && w.item.chopped);
    const onBoard = where.find((w) => w.tile?.kind === 'board' && w.item.kind === 'ingredient' && !w.item.chopped);
    const rawHeld = humanHolds((it) => it.kind === 'ingredient' && !it.chopped);
    if (plate && plateKey(plate.item) === key) {
      g = { step: 'serve', ing: null, target: first('serve')!.index };
    } else if (chopped) {
      // Bring plate and chopped food together.
      const holdingPlate = humanHolds((it) => it.kind === 'plate');
      const target = holdingPlate ? chopped.tile : plate?.tile ?? first('plates');
      g = { step: 'plate', ing: chopped.item.ingredient, target: target ? target.index : -1 };
    } else if (onBoard) {
      g = { step: 'chop', ing: onBoard.item.ingredient, target: onBoard.tile!.index };
    } else if (rawHeld) {
      const board = first('board', (t) => !t.item);
      g = { step: 'board', ing: null, target: board ? board.index : -1 };
    } else {
      const have = plate ? plate.item.contents : [];
      const need = recipe.parts.find((p) => !have.includes(p)) ?? recipe.parts[0];
      g = { step: this.guideWalked ? 'take' : 'move', ing: need, target: first('crate', (t) => t.ingredient === need)?.index ?? -1 };
    }
    const old = this.guide;
    if (!old || old.step !== g.step || old.ing !== g.ing || old.target !== g.target) {
      this.guide = g;
      this.version++;
    }
  }

  /** Bots only wander: they are here to load the renderer and the collision code. */
  private botControl(cook: Cook, dt: number): ControlState {
    const out = cook.ctl;
    const b = cook.bot;
    out.grab = out.use = out.dash = out.ping = false;
    out.mx = out.mz = 0;
    b.timer -= dt;
    if (b.wait > 0) {
      b.wait -= dt;
      return out;
    }
    const dx = b.tx - cook.x;
    const dz = b.tz - cook.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.25 || b.timer <= 0) {
      const t = this.level.floors[Math.floor(Math.random() * this.level.floors.length)];
      b.tx = t.x;
      b.tz = t.z;
      b.timer = 3.5;
      b.wait = Math.random() < 0.3 ? 0.4 + Math.random() : 0;
      return out;
    }
    out.mx = (dx / d) * 0.75;
    out.mz = (dz / d) * 0.75;
    out.dash = Math.random() < 0.004;
    return out;
  }

  // ---- helpers -------------------------------------------------------------

  private clearItems(): void {
    for (const it of this.items.values()) it.mesh.removeFromParent();
    this.items.clear();
    for (const c of this.cooks) c.held = null;
    if (this.level) for (const t of this.level.tiles) t.item = null;
  }
  private spawn(kind: ItemKind, ing: Ingredient | null): Item {
    const it = createItem(kind, ing);
    this.items.set(it.id, it);
    return it;
  }
  private give(cook: Cook, it: Item): void {
    this.version++;
    cook.held = it;
    cook.hold.add(it.mesh);
    it.mesh.position.set(0, 0, 0);
    it.pop = 1;
  }
  private putOn(t: Tile, it: Item): void {
    this.version++;
    t.item = it;
    if (t.kind === 'belt') t.progress = 0;
    this.level.items.add(it.mesh);
    it.mesh.position.set(t.x, this.level.surfaceY(t), t.z);
    it.pop = 1;
  }
  private takeFrom(t: Tile, it: Item): void {
    t.item = null;
    this.destroy(it);
  }
  /** The held item is used up or put away. */
  private drop(cook: Cook, it: Item, silent = false): void {
    this.destroy(it);
    cook.held = null;
    if (!silent) this.play('drop', cook);
  }
  private destroy(it: Item): void {
    this.version++;
    it.mesh.removeFromParent();
    this.items.delete(it.id);
  }
  private reject(cook: Cook, text: string): void {
    this.play('wrong', cook);
    this.say(text, false);
  }
  private say(text: string, good: boolean): void {
    this.toast = { text, t: 1.6, good, seq: ++this.toastSeq };
    this.version++;
  }
  private play(name: SfxName, cook: Cook): void {
    this.out.sound(name, (cook.x / (this.level.w / 2)) * 0.7);
  }
}

/** Extra tip for a combo of this length: nothing for a single serve, then COMBO_TIP more per step. */
export function comboBonus(combo: number): number {
  return Math.max(0, Math.min(COMBO_MAX, combo) - 1) * COMBO_TIP;
}

/** Seconds to the next warning tick: slow at the warning, fast just before the food burns. */
export function tickGap(burn: number): number {
  const k = Math.max(0, Math.min(1, (burn - BURN_WARN) / (1 - BURN_WARN)));
  return TICK_SLOW + (TICK_FAST - TICK_SLOW) * k;
}

/** A chopped filling into an unrolled sushi (at most 2 kinds). */
function canFill(roll: Item, ing: Item): boolean {
  return (
    roll.kind === 'sushi' &&
    !roll.chopped &&
    ing.kind === 'ingredient' &&
    ing.chopped &&
    ing.ingredient !== null &&
    canUse(ing.ingredient, 'sushi') &&
    roll.contents.length < 2 &&
    !roll.contents.includes(ing.ingredient)
  );
}

/** Cooked rice poured from a pot onto an unrolled sushi. */
function canRice(pot: Item, roll: Item): boolean {
  const inside = pot.contents[0];
  return (
    pot.kind === 'pot' &&
    roll.kind === 'sushi' &&
    !roll.chopped &&
    !roll.soup &&
    !!inside &&
    canUse(inside, 'sushi') &&
    potDone(pot) &&
    !potBurnt(pot)
  );
}

/** Topping a raw pizza base with chopped tomato, mozzarella or basil. */
function canTop(pizza: Item, ing: Item): boolean {
  return (
    pizza.kind === 'pizza' &&
    pizza.cook === 0 &&
    ing.kind === 'ingredient' &&
    ing.chopped &&
    ing.ingredient !== null &&
    canUse(ing.ingredient, 'pizza') &&
    pizza.contents.length < 3 &&
    !pizza.contents.includes(ing.ingredient)
  );
}

function addTopping(pizza: Item, ing: Item): void {
  if (!ing.ingredient) return;
  pizza.contents.push(ing.ingredient);
  pizza.contents.sort();
  refreshItemMesh(pizza);
  pizza.pop = 1;
}

function canPlate(plate: Item, ing: Item): boolean {
  if (plate.kind === 'plate' && plate.soup && isBowl(plate.soup) && !plate.dirty) {
    return (
      ing.kind === 'ingredient' &&
      ing.chopped &&
      ing.ingredient !== null &&
      canUse(ing.ingredient, ING[plate.soup].bowl!) &&
      plate.contents.length < 2 &&
      !plate.contents.includes(ing.ingredient)
    );
  }
  return (
    plate.kind === 'plate' &&
    !plate.dirty &&
    !plate.soup &&
    ing.kind === 'ingredient' &&
    ing.chopped &&
    ing.ingredient !== null &&
    canUse(ing.ingredient, 'salad') &&
    plate.contents.length < 3 &&
    !plate.contents.includes(ing.ingredient)
  );
}

function addToPlate(plate: Item, ing: Item): void {
  if (!ing.ingredient) return;
  plate.contents.push(ing.ingredient);
  plate.contents.sort();
  refreshItemMesh(plate);
  plate.pop = 1;
}

function canPot(pot: Item, ing: Item): boolean {
  return (
    pot.kind === 'pot' &&
    !potBurnt(pot) &&
    ing.kind === 'ingredient' &&
    ing.ingredient !== null &&
    (boils(ing.ingredient) ? !ing.chopped : ing.chopped) &&
    canUse(ing.ingredient, 'pot') &&
    (pot.contents.length === 0 || (pot.contents[0] === ing.ingredient && pot.contents.length < potCapacity(pot)))
  );
}

/** Burn warning badge: a vermilion wooden disc with a honey rim and a white "!" (drawn once, browser only). */
let warnTex: THREE.CanvasTexture | null = null;
function warnTexture(): THREE.CanvasTexture {
  if (warnTex) return warnTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#8d6e63';
  g.beginPath();
  g.arc(64, 68, 54, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#f5b041';
  g.beginPath();
  g.arc(64, 62, 54, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#e65100';
  g.beginPath();
  g.arc(64, 62, 44, 0, Math.PI * 2);
  g.fill();
  // The "!" is drawn as shapes, so it needs no font.
  g.fillStyle = '#fff8e1';
  g.beginPath();
  g.roundRect(55, 26, 18, 46, 8);
  g.fill();
  g.beginPath();
  g.arc(64, 88, 10, 0, Math.PI * 2);
  g.fill();
  warnTex = new THREE.CanvasTexture(c);
  warnTex.colorSpace = THREE.SRGBColorSpace;
  return warnTex;
}

/** Speech-bubble textures for pings, one per icon and colour. */
const pingTextures = new Map<string, THREE.CanvasTexture>();
function pingTexture(icon: string, color: number): THREE.CanvasTexture {
  const key = `${icon}|${color}`;
  let tex = pingTextures.get(key);
  if (tex) return tex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#' + color.toString(16).padStart(6, '0');
  g.beginPath();
  g.arc(64, 58, 52, 0, Math.PI * 2);
  g.moveTo(48, 100);
  g.lineTo(64, 126);
  g.lineTo(80, 100);
  g.fill();
  g.fillStyle = '#fffaf0';
  g.beginPath();
  g.arc(64, 58, 42, 0, Math.PI * 2);
  g.fill();
  g.font = '54px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(icon, 64, 62);
  tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  pingTextures.set(key, tex);
  return tex;
}

function canPour(pot: Item, plate: Item): boolean {
  return pot.kind === 'pot' && potDone(pot) && plate.kind === 'plate' && !plate.dirty && !plate.soup && plate.contents.length === 0;
}
