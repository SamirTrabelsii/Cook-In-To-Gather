import { ING, INGREDIENT_LIST } from './ingredients';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ingredientMesh } from './items';
import type { LevelDef } from './levels';
import type { Ingredient, ProgressBar, Tile, TileKind } from './types';

export const COUNTER_H = 0.9;
/** Look test (?look=bistro): colours that a trial look may change before a kitchen is built. */
export const LOOK = { ground: 0x8cc965 };

/** Stations with a progress bar, whose moving values go out 30 times a second online. */
const PROGRESS_KINDS: TileKind[] = ['board', 'stove', 'sink', 'planter', 'oven', 'compost'];

const LEGEND: Record<string, { kind: TileKind; ingredient?: Ingredient }> = {
  '.': { kind: 'floor' },
  '#': { kind: 'counter' },
  C: { kind: 'counter' },
  K: { kind: 'board' },
  H: { kind: 'stove' },
  W: { kind: 'sink' },
  R: { kind: 'return' },
  P: { kind: 'plates' },
  S: { kind: 'serve' },
  X: { kind: 'bin' },
  Y: { kind: 'planter' },
  V: { kind: 'oven' },
  '=': { kind: 'woodpile' },
  Q: { kind: 'compost' },
  '~': { kind: 'mat' },
  '>': { kind: 'belt' },
  '<': { kind: 'belt' },
  '^': { kind: 'belt' },
  v: { kind: 'belt' },
};
/** Which way each belt letter carries things: [di, dj]. */
const BELT_DIR: Record<string, [number, number]> = { '>': [1, 0], '<': [-1, 0], '^': [0, -1], v: [0, 1] };
/** Seconds for a belt to carry an item one tile. */
export const BELT_TIME = 1.1;
// Crates and seed boxes take their letters from the ingredient table.
for (const ing of INGREDIENT_LIST) {
  const { crate, seeds } = ING[ing];
  for (const [ch, kind] of [
    [crate, 'crate'],
    [seeds, 'seeds'],
  ] as const) {
    if (!ch) continue;
    if (LEGEND[ch]) throw new Error(`Layout letter ${ch} for ${ing} is already used`);
    LEGEND[ch] = { kind, ingredient: ing };
  }
}
/** Layout letters, for tests and tools. */
export const LEGEND_LETTERS = (): string[] => Object.keys(LEGEND);

// Wooden-toy palette: honey and walnut bodies, birch tops, green for the serving pass.
const BODY_COLOR: Partial<Record<TileKind, number>> = {
  counter: 0xc08552,
  crate: 0xa8703f,
  seeds: 0xa8703f,
  board: 0xc08552,
  plates: 0xc08552,
  serve: 0x3f8f3a,
  stove: 0x5e5550,
  sink: 0xc08552,
  return: 0x8d6e63,
  planter: 0x8d5a34,
  oven: 0xc0623f,
  woodpile: 0x7a4e2a,
  compost: 0x6b8f3a,
  mat: 0xc08552,
  belt: 0x6d5a4e,
};
const TOP_COLOR: Partial<Record<TileKind, number>> = {
  counter: 0xf6e6c4,
  crate: 0xe9c995,
  seeds: 0xdcebbf,
  board: 0xf6e6c4,
  plates: 0xf6e6c4,
  serve: 0x9bdc7e,
  stove: 0x3a3633,
  sink: 0xe3ecef,
  return: 0xc9b8a6,
  planter: 0x9a6a42,
  oven: 0xb5aaa0,
  woodpile: 0x5a3a20,
  compost: 0x4a3524,
  mat: 0xf6e6c4,
  belt: 0x3b332d,
};

/**
 * A soft wood-grain pattern made in code (no image file, works without a browser).
 * It is mostly white, so it only darkens the colour each counter already has.
 */
function woodGrain(): THREE.DataTexture {
  const N = 64;
  const data = new Uint8Array(N * N * 4);
  const rand = rng(7);
  const waves = Array.from({ length: 5 }, () => [rand() * 6, rand() * 0.25 + 0.05, rand() * 9]);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let v = 0;
      for (const [f, a, ph] of waves) v += Math.sin((x / N) * Math.PI * 2 * (3 + f) + Math.sin((y / N) * Math.PI * 2 + ph) * a * 6);
      const ring = 0.5 + v / 10;
      const g = 232 + Math.round(23 * ring);
      const k = (y * N + x) * 4;
      data[k] = g;
      data[k + 1] = g - 4;
      data[k + 2] = g - 10;
      data[k + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, N, N);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
const std = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra });
const GRAIN = woodGrain();
/** Painted wood: matte, with the shared grain. */
const woodMat = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) => std(color, { map: GRAIN, roughness: 0.75, ...extra });

const MAT = {
  white: std(0xffffff),
  shinyWhite: std(0xffffff, { roughness: 0.45 }),
  woodBody: woodMat(0xffffff),
  woodTop: woodMat(0xffffff, { roughness: 0.6 }),
  crate: woodMat(0xc28a52),
  wood: woodMat(0xd9a066, { roughness: 0.7 }),
  dark: std(0x2b2730),
  steel: std(0xd6dde3, { metalness: 0.7, roughness: 0.3 }),
  plate: std(0xf6f3ec, { roughness: 0.3 }),
  dirty: std(0xc9bc9c, { roughness: 0.85 }),
  bin: woodMat(0xa8703f),
  arrow: std(0xffffff, { emissive: 0x9ff5e8, emissiveIntensity: 0.6 }),
  wall: std(0xfbeed6, { roughness: 0.9 }),
  shelf: woodMat(0xa8703f),
  trim: woodMat(0xc08552),
  pot: std(0xc0623f),
  leaf: std(0x5fae45, { flatShading: true }),
  trunk: woodMat(0x8d6e63),
  fence: woodMat(0xd9a066),
  water: std(0x5fb7d6, { roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.85 }),
  grate: std(0x15161a, { metalness: 0.5, roughness: 0.4 }),
  packet: std(0xf3e3c3),
  hatch: std(0x23262e),
  brick: std(0xc0623f, { roughness: 0.9, side: THREE.DoubleSide }),
  soil: std(0x3b2a1e, { roughness: 1 }),
  sack: std(0x7a5a38, { roughness: 0.95 }),
  basil: std(0x2f9a45, { roughness: 0.6 }),
  pellet: std(0xd8b27a, { roughness: 1 }),
};

const GEO = {
  crate: new THREE.BoxGeometry(0.84, 0.24, 0.84),
  plate: new THREE.CylinderGeometry(0.3, 0.24, 0.05, 28),
  barBg: new THREE.PlaneGeometry(0.76, 0.16),
  barFill: new THREE.PlaneGeometry(0.68, 0.09),
  burner: new THREE.TorusGeometry(0.22, 0.035, 8, 28),
  flame: new THREE.TorusGeometry(0.16, 0.03, 6, 24),
  basin: new THREE.BoxGeometry(0.62, 0.04, 0.56),
  tap: new THREE.CylinderGeometry(0.03, 0.03, 0.34, 8),
  rackBar: new THREE.BoxGeometry(0.04, 0.22, 0.04),
  soil: new THREE.BoxGeometry(0.86, 0.06, 0.86),
  sproutLeaf: new THREE.ConeGeometry(0.075, 0.42, 5),
  carrotTop: new THREE.ConeGeometry(0.12, 0.22, 12),
  packet: new THREE.BoxGeometry(0.18, 0.24, 0.03),
  dome: new THREE.SphereGeometry(0.44, 20, 10, 0, Math.PI, 0, Math.PI / 2),
  chimney: new THREE.CylinderGeometry(0.06, 0.07, 0.3, 10),
  glow: new THREE.CircleGeometry(0.34, 24),
  fill: new THREE.BoxGeometry(0.8, 0.3, 0.8),
  sack: new THREE.SphereGeometry(0.13, 10, 8),
  bushLeaf: new THREE.SphereGeometry(0.11, 10, 6),
  pellet: new THREE.SphereGeometry(0.03, 6, 4),
};

const SOIL_DRY = new THREE.Color(0xb08a62);
const SOIL_WET = new THREE.Color(0x4a3222);

function shadowed<T extends THREE.Object3D>(o: T, cast = true, receive = true): T {
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = cast;
      c.receiveShadow = receive;
    }
  });
  return o;
}

/** Small deterministic random generator, so decor looks the same on every load. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Moving parts of a station that the game animates. */
export interface StationLook {
  flame?: THREE.Mesh;
  flameMat?: THREE.MeshStandardMaterial;
  stack?: THREE.Mesh[];
  rack?: THREE.Mesh[];
  soilMat?: THREE.MeshStandardMaterial;
  sprout?: THREE.Group;
  carrot?: THREE.Mesh;
  bush?: THREE.Group;
  pellets?: THREE.Group;
  /** Compost: soil level inside the bin. */
  fill?: THREE.Mesh;
  /** Belt: slats that slide along, and which way. */
  slats?: THREE.Mesh[];
  dir?: [number, number];
}

export class Level {
  readonly w: number;
  readonly h: number;
  readonly tiles: Tile[] = [];
  readonly floors: Tile[] = [];
  /** Tiles with a progress bar: boards, stoves, sinks, planters (in tile order). */
  readonly progressTiles: Tile[] = [];
  readonly spawns: [number, number][] = [];
  /** Where the round starts with a pot (stoves) or the watering can. */
  readonly potTiles: Tile[] = [];
  readonly canTiles: Tile[] = [];
  /** Conveyor belt tiles, in tile order. */
  readonly beltTiles: Tile[] = [];
  readonly looks = new Map<number, StationLook>();
  readonly group = new THREE.Group();
  /** Items resting on counters live here. */
  readonly items = new THREE.Group();
  private disposables: { dispose(): void }[] = [];
  /** The rush cat (kitchens with a dinner rush) and the floor tile it is blocking. */
  private cat: THREE.Group | null = null;
  catTile: Tile | null = null;

  constructor(readonly def: LevelDef) {
    const layout = def.layout;
    this.w = layout[0].length;
    this.h = layout.length;
    const spawns: [number, number][] = [];
    for (let j = 0; j < this.h; j++) {
      for (let i = 0; i < this.w; i++) {
        const ch = layout[j][i] ?? '.';
        const def = LEGEND[ch] ?? LEGEND['.'];
        const t: Tile = {
          index: j * this.w + i,
          i,
          j,
          x: this.cx(i),
          z: this.cz(j),
          kind: def.kind,
          solid: def.kind !== 'floor',
          ingredient: def.ingredient ?? null,
          item: null,
          bar: null,
          count: 0,
          clean: 0,
          progress: 0,
          plant: null,
          next: null,
        };
        this.tiles.push(t);
        if (!t.solid) this.floors.push(t);
        if (PROGRESS_KINDS.includes(t.kind)) this.progressTiles.push(t);
        if (t.kind === 'stove') this.potTiles.push(t);
        if (ch === 'C') this.canTiles.push(t);
        if (t.kind === 'belt') this.beltTiles.push(t);
        if (ch >= '1' && ch <= '4') spawns[Number(ch) - 1] = [t.x, t.z];
      }
    }
    for (let k = 0; k < 4; k++) this.spawns.push(spawns[k] ?? [this.floors[k].x, this.floors[k].z]);
    // A belt carries onto the next belt, or onto a plain counter at its end; otherwise items stop at the end.
    for (const t of this.beltTiles) {
      const [di, dj] = BELT_DIR[layout[t.j][t.i]];
      const n = this.tile(t.i + di, t.j + dj);
      t.next = n && (n.kind === 'belt' || n.kind === 'counter') ? n : null;
    }
    // Front of each line first, so a queue moves along together in one step.
    const toEnd = (t: Tile): number => {
      let n = 0;
      for (let u: Tile | null = t; u?.kind === 'belt' && n <= this.beltTiles.length; u = u.next) n++;
      return n;
    };
    const order = new Map(this.beltTiles.map((t) => [t, toEnd(t)]));
    this.beltTiles.sort((a, b) => order.get(a)! - order.get(b)! || a.index - b.index);
    this.group.add(this.items);
    this.build();
    // Added after the still parts are merged: the cat comes and goes.
    if (def.rush) this.group.add((this.cat = this.buildCat()));
  }

  /** The cat naps on a floor tile and blocks it (-1: no cat). */
  setCat(index: number): void {
    if (this.catTile) this.catTile.solid = false;
    this.catTile = index >= 0 ? (this.tiles[index] ?? null) : null;
    if (this.catTile) this.catTile.solid = true;
    if (!this.cat) return;
    this.cat.visible = !!this.catTile;
    if (this.catTile) this.cat.position.set(this.catTile.x, 0, this.catTile.z);
  }

  private buildCat(): THREE.Group {
    const cat = new THREE.Group();
    const fur = this.own(std(0xe8903a, { roughness: 0.9 }));
    const dark = this.own(std(0x6b4226, { roughness: 0.9 }));
    const ball = this.own(new THREE.SphereGeometry(0.3, 12, 8));
    const part = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1): void => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      m.castShadow = true;
      cat.add(m);
    };
    part(ball, fur, 0, 0.2, 0, 1.3, 0.75, 1.1);
    part(ball, fur, 0.2, 0.34, 0.22, 0.65, 0.6, 0.6);
    const ear = this.own(new THREE.ConeGeometry(0.07, 0.13, 4));
    part(ear, dark, 0.11, 0.54, 0.22);
    part(ear, dark, 0.3, 0.54, 0.22);
    const tail = this.own(new THREE.TorusGeometry(0.3, 0.06, 6, 14, Math.PI * 1.2));
    const t = new THREE.Mesh(tail, dark);
    t.rotation.x = -Math.PI / 2;
    t.position.set(-0.05, 0.1, 0.05);
    cat.add(t);
    cat.visible = false;
    return cat;
  }

  cx(i: number): number {
    return i - (this.w - 1) / 2;
  }
  cz(j: number): number {
    return j - (this.h - 1) / 2;
  }
  tile(i: number, j: number): Tile | null {
    if (i < 0 || j < 0 || i >= this.w || j >= this.h) return null;
    return this.tiles[j * this.w + i];
  }
  /** Outside the grid counts as a wall. */
  solid(i: number, j: number): boolean {
    const t = this.tile(i, j);
    return !t || t.solid;
  }
  /** Height where items rest on this tile. */
  surfaceY(t: Tile): number {
    if (t.kind === 'board') return COUNTER_H + 0.05;
    if (t.kind === 'stove' || t.kind === 'oven') return COUNTER_H + 0.04;
    if (t.kind === 'mat') return COUNTER_H + 0.025;
    if (t.kind === 'belt') return COUNTER_H + 0.02;
    return COUNTER_H;
  }
  tilesOf(kind: TileKind): Tile[] {
    return this.tiles.filter((t) => t.kind === kind);
  }

  /** Reset per-round station state (plate counts, plants). */
  resetStations(cleanPlates: number): void {
    this.setCat(-1);
    for (const t of this.tiles) {
      t.item = null;
      t.count = t.kind === 'plates' ? cleanPlates : 0;
      t.clean = 0;
      t.progress = 0;
      t.plant = null;
    }
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
  }

  /** Per rendered frame: plate stacks, sinks, stove flames, plants. */
  animate(time: number, cooking: (t: Tile) => number): void {
    // Slow, sleepy breathing.
    if (this.cat?.visible) this.cat.scale.y = 1 + Math.sin(time * 2.2) * 0.06;
    for (const [index, look] of this.looks) {
      const t = this.tiles[index];
      if (look.stack) {
        const n = t.kind === 'plates' ? (t.count < 0 ? 4 : t.count) : t.kind === 'sink' ? t.count : t.count;
        look.stack.forEach((m, k) => (m.visible = k < n));
      }
      if (look.rack) look.rack.forEach((m, k) => (m.visible = k < t.clean));
      if (look.slats && look.dir) {
        const [di, dj] = look.dir;
        look.slats.forEach((s, k) => {
          const u = ((time / BELT_TIME + k / look.slats!.length) % 1) - 0.5;
          s.position.x = di * u;
          s.position.z = dj * u;
        });
      }
      if (look.flame && look.flameMat) {
        const heat = cooking(t);
        look.flame.visible = heat > 0;
        look.flameMat.emissiveIntensity = 1.2 + Math.sin(time * 18 + index) * 0.35 * heat;
        // A wood fire shrinks as it burns down.
        look.flame.scale.setScalar((0.5 + 0.5 * Math.min(1, heat)) * (0.92 + Math.sin(time * 23 + index * 3) * 0.06));
      }
      if (look.soilMat && look.sprout && look.carrot && look.bush && look.pellets) {
        const p = t.plant;
        look.soilMat.color.copy(SOIL_DRY).lerp(SOIL_WET, p ? Math.min(1, p.water * 1.6) : 0);
        look.sprout.visible = !!p;
        look.pellets.visible = !!p?.fert;
        if (p) {
          const ripe = p.growth >= 1;
          const g = 0.3 + Math.min(1, p.growth) * 0.8 + (ripe ? Math.abs(Math.sin(time * 5 + index)) * 0.12 : 0);
          look.sprout.scale.set(g, g, g);
          look.sprout.rotation.z = Math.sin(time * 2 + index) * 0.08;
          look.carrot.visible = ripe && ING[p.ing].ripe === 'root';
          look.bush.visible = ripe && ING[p.ing].ripe === 'bush';
        }
      }
      if (look.fill) {
        look.fill.visible = t.progress > 0.01;
        look.fill.scale.y = Math.max(0.05, t.progress);
        look.fill.position.y = 0.02 + 0.15 * look.fill.scale.y;
      }
    }
  }

  private own<T extends { dispose(): void }>(d: T): T {
    this.disposables.push(d);
    return d;
  }

  private build(): void {
    const g = this.group;
    const m4 = new THREE.Matrix4();
    const col = new THREE.Color();

    // Garden lawn around the kitchen.
    const ground = new THREE.Mesh(this.own(new THREE.PlaneGeometry(80, 80)), this.own(std(LOOK.ground, { roughness: 1 })));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.1;
    ground.receiveShadow = true;
    g.add(ground);

    // Kitchen floor: every tile in a single instanced draw call.
    const floor = new THREE.InstancedMesh(this.own(new THREE.BoxGeometry(1, 0.1, 1)), this.own(woodMat(0xffffff, { roughness: 0.85 })), this.tiles.length);
    // Honey floor planks, a step darker than the birch counter tops so stations stand out.
    const floorA = this.def.theme?.floorA ?? 0xe0b47e;
    const floorB = this.def.theme?.floorB ?? 0xd3a26b;
    this.tiles.forEach((t, k) => {
      floor.setMatrixAt(k, m4.makeTranslation(t.x, -0.05, t.z));
      floor.setColorAt(k, col.setHex((t.i + t.j) % 2 ? floorA : floorB));
    });
    floor.receiveShadow = true;
    g.add(floor);

    // Counter bodies and tops: two instanced draws for all counter-like tiles.
    const counters = this.tiles.filter((t) => t.solid && t.kind !== 'bin');
    const bodyH = COUNTER_H - 0.08;
    // Rounded edges make the counters read as chunky toy blocks.
    const bodies = new THREE.InstancedMesh(this.own(new RoundedBoxGeometry(0.96, bodyH, 0.96, 1, 0.06)), MAT.woodBody, counters.length);
    const tops = new THREE.InstancedMesh(this.own(new RoundedBoxGeometry(1, 0.1, 1, 1, 0.04)), MAT.woodTop, counters.length);
    counters.forEach((t, k) => {
      bodies.setMatrixAt(k, m4.makeTranslation(t.x, bodyH / 2, t.z));
      bodies.setColorAt(k, col.setHex(BODY_COLOR[t.kind] ?? 0x8d5b45));
      tops.setMatrixAt(k, m4.makeTranslation(t.x, COUNTER_H - 0.05, t.z));
      tops.setColorAt(k, col.setHex(TOP_COLOR[t.kind] ?? 0xf2ece1));
    });
    g.add(shadowed(bodies), shadowed(tops));

    for (const t of this.tiles) {
      switch (t.kind) {
        case 'crate':
          g.add(this.crate(t));
          break;
        case 'seeds':
          g.add(this.seedBox(t));
          break;
        case 'board':
          g.add(this.board(t));
          break;
        case 'plates':
          g.add(this.plateStack(t, 6, MAT.plate));
          break;
        case 'return':
          g.add(this.returnHatch(t));
          break;
        case 'serve':
          g.add(this.servePass(t));
          break;
        case 'bin':
          g.add(this.bin(t));
          break;
        case 'stove':
          g.add(this.stove(t));
          break;
        case 'sink':
          g.add(this.sink(t));
          break;
        case 'planter':
          g.add(this.planter(t));
          break;
        case 'oven':
          g.add(this.oven(t));
          break;
        case 'compost':
          g.add(this.compost(t));
          break;
        case 'woodpile':
          g.add(this.woodpile(t));
          break;
        case 'mat':
          g.add(this.mat(t));
          break;
        case 'belt':
          g.add(this.belt(t));
          break;
        default:
          break;
      }
      if (this.progressTiles.includes(t)) {
        t.bar = this.bar(t);
        g.add(t.bar.group);
      }
    }
    this.walls();
    this.dining();
    this.bakeStatic();
  }

  /**
   * Phones: merge every part of the kitchen that never moves into one mesh per material.
   * It looks exactly the same, but costs a handful of draw calls instead of hundreds.
   * Moving parts (flames, plate stacks, plants, belt slats, progress bars, items) stay separate.
   */
  private bakeStatic(): void {
    const moving = new Set<THREE.Object3D>([this.items]);
    for (const look of this.looks.values()) {
      for (const v of Object.values(look)) {
        if (Array.isArray(v)) v.forEach((o) => o instanceof THREE.Object3D && moving.add(o));
        else if (v instanceof THREE.Object3D) moving.add(v);
      }
    }
    for (const t of this.tiles) if (t.bar) moving.add(t.bar.group);
    this.group.updateMatrixWorld(true);
    const toGroup = new THREE.Matrix4().copy(this.group.matrixWorld).invert();
    const buckets = new Map<string, THREE.Mesh[]>();
    const visit = (o: THREE.Object3D): void => {
      if (moving.has(o) || !o.visible) return;
      const m = o as THREE.Mesh;
      if (m.isMesh && !(o as THREE.InstancedMesh).isInstancedMesh && !Array.isArray(m.material) && !m.material.transparent && m.renderOrder === 0) {
        const geo = m.geometry;
        const attrs = Object.keys(geo.attributes).sort().map((k) => `${k}${geo.attributes[k].itemSize}`).join(',');
        const key = `${m.material.uuid}|${m.castShadow ? 1 : 0}${m.receiveShadow ? 1 : 0}|${geo.index ? 'i' : 'n'}|${attrs}`;
        let list = buckets.get(key);
        if (!list) buckets.set(key, (list = []));
        list.push(m);
      }
      for (const c of o.children) visit(c);
    };
    visit(this.group);
    const m4 = new THREE.Matrix4();
    for (const list of buckets.values()) {
      if (list.length < 2) continue;
      const parts = list.map((m) => m.geometry.clone().applyMatrix4(m4.multiplyMatrices(toGroup, m.matrixWorld)));
      const merged = mergeGeometries(parts);
      parts.forEach((p) => p.dispose());
      if (!merged) continue;
      const first = list[0];
      const mesh = new THREE.Mesh(this.own(merged), first.material);
      mesh.castShadow = first.castShadow;
      mesh.receiveShadow = first.receiveShadow;
      for (const m of list) m.removeFromParent();
      this.group.add(mesh);
    }
  }

  private crate(t: Tile): THREE.Group {
    const c = new THREE.Group();
    c.position.set(t.x, COUNTER_H, t.z);
    const box = new THREE.Mesh(GEO.crate, MAT.crate);
    box.position.y = 0.12;
    c.add(box);
    const ing = t.ingredient ?? 'tomato';
    for (const [x, z] of [
      [-0.18, -0.15],
      [0.18, -0.1],
      [0, 0.17],
    ]) {
      const m = ingredientMesh(ing, false, ing === 'carrot' ? 0.8 : 0.95);
      m.position.set(x, 0.18, z);
      m.rotation.y = x * 4;
      c.add(m);
    }
    return shadowed(c);
  }

  private seedBox(t: Tile): THREE.Group {
    const c = new THREE.Group();
    c.position.set(t.x, COUNTER_H, t.z);
    const box = new THREE.Mesh(GEO.crate, MAT.crate);
    box.position.y = 0.12;
    box.scale.y = 0.7;
    c.add(box);
    for (let k = 0; k < 5; k++) {
      const p = new THREE.Mesh(GEO.packet, MAT.packet);
      p.position.set(-0.28 + k * 0.14, 0.25, (k % 2) * 0.1 - 0.05);
      p.rotation.set(-0.35, 0, (k - 2) * 0.12);
      c.add(p);
    }
    const sprout = ingredientMesh(t.ingredient ?? 'carrot', false, 0.7);
    sprout.position.set(0, 0.3, 0.2);
    c.add(sprout);
    return shadowed(c);
  }

  /** Bamboo sushi mat: thin slats side by side. */
  private mat(t: Tile): THREE.Group {
    const m = new THREE.Group();
    m.position.set(t.x, COUNTER_H, t.z);
    const slat = this.own(new THREE.CylinderGeometry(0.022, 0.022, 0.6, 6));
    const bamboo = this.own(std(0xc9b27a, { roughness: 0.7 }));
    for (let k = 0; k < 12; k++) {
      const s = new THREE.Mesh(slat, bamboo);
      s.rotation.x = Math.PI / 2;
      s.position.set(-0.3 + k * 0.055, 0.02, 0);
      m.add(s);
    }
    return shadowed(m);
  }

  /** Conveyor belt: a dark band with slats that slide the way it runs. */
  private belt(t: Tile): THREE.Group {
    const b = new THREE.Group();
    b.position.set(t.x, COUNTER_H, t.z);
    const [di, dj] = BELT_DIR[this.def.layout[t.j][t.i]];
    const across = di !== 0;
    const band = new THREE.Mesh(this.own(new THREE.BoxGeometry(across ? 1 : 0.7, 0.02, across ? 0.7 : 1)), this.own(std(0x24262b, { roughness: 0.9 })));
    band.position.y = 0.01;
    b.add(band);
    const slatGeo = this.own(new THREE.BoxGeometry(across ? 0.05 : 0.62, 0.012, across ? 0.62 : 0.05));
    const slatMat = this.own(std(0x6c717c, { roughness: 0.6, metalness: 0.3 }));
    const slats: THREE.Mesh[] = [];
    for (let k = 0; k < 4; k++) {
      const s = new THREE.Mesh(slatGeo, slatMat);
      s.position.y = 0.024;
      b.add(s);
      slats.push(s);
    }
    this.looks.set(t.index, { slats, dir: [di, dj] });
    return b;
  }

  private board(t: Tile): THREE.Group {
    const b = new THREE.Group();
    b.position.set(t.x, COUNTER_H, t.z);
    const slab = new THREE.Mesh(this.own(new THREE.BoxGeometry(0.72, 0.05, 0.56)), MAT.wood);
    slab.position.y = 0.025;
    const handle = new THREE.Mesh(this.own(new THREE.BoxGeometry(0.06, 0.04, 0.14)), MAT.dark);
    handle.position.set(0.32, 0.07, 0.24);
    const blade = new THREE.Mesh(this.own(new THREE.BoxGeometry(0.08, 0.015, 0.24)), MAT.steel);
    blade.position.set(0.32, 0.06, 0.05);
    b.add(slab, handle, blade);
    return shadowed(b);
  }

  private stove(t: Tile): THREE.Group {
    const s = new THREE.Group();
    s.position.set(t.x, COUNTER_H, t.z);
    const burner = new THREE.Mesh(GEO.burner, MAT.grate);
    burner.rotation.x = Math.PI / 2;
    burner.position.y = 0.02;
    const flameMat = this.own(std(0xff7a2a, { emissive: 0xff5a1a, emissiveIntensity: 1.2, roughness: 0.4 }));
    const flame = new THREE.Mesh(GEO.flame, flameMat);
    flame.rotation.x = Math.PI / 2;
    flame.position.y = 0.035;
    flame.visible = false;
    // Knobs on the front edge, facing the cook.
    const [kx, kz] = this.inward(t);
    for (const d of [-0.25, 0.25]) {
      const knob = new THREE.Mesh(this.own(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 10)), MAT.steel);
      knob.rotation.set(kz ? Math.PI / 2 : 0, 0, kx ? Math.PI / 2 : 0);
      knob.position.set(kx * 0.5 + kz * d, -0.14, kz * 0.5 + kx * d);
      s.add(knob);
    }
    s.add(burner, flame);
    this.looks.set(t.index, { flame, flameMat });
    return shadowed(s);
  }

  /** Unit vector from the tile towards the kitchen's inside. */
  private inward(t: Tile): [number, number] {
    if (t.j === 0) return [0, 1];
    if (t.j === this.h - 1) return [0, -1];
    if (t.i === 0) return [1, 0];
    if (t.i === this.w - 1) return [-1, 0];
    return [0, 1];
  }

  private sink(t: Tile): THREE.Group {
    const s = new THREE.Group();
    s.position.set(t.x, COUNTER_H, t.z);
    const water = new THREE.Mesh(GEO.basin, MAT.water);
    water.position.y = 0.005;
    const [ix, iz] = this.inward(t);
    const tap = new THREE.Mesh(GEO.tap, MAT.steel);
    tap.position.set(-ix * 0.36, 0.17, -iz * 0.36);
    const spout = new THREE.Mesh(this.own(new THREE.BoxGeometry(0.05, 0.05, 0.2)), MAT.steel);
    spout.position.set(-ix * 0.28, 0.32, -iz * 0.28);
    spout.rotation.y = Math.atan2(ix, iz);
    s.add(water, tap, spout);
    // Dirty plates soaking, and a drying rack for clean ones.
    const stack: THREE.Mesh[] = [];
    for (let k = 0; k < 4; k++) {
      const p = new THREE.Mesh(GEO.plate, MAT.dirty);
      p.position.set(-0.08 + k * 0.05, 0.03 + k * 0.03, 0);
      p.rotation.z = 0.3;
      p.visible = false;
      stack.push(p);
      s.add(p);
    }
    const rack: THREE.Mesh[] = [];
    // Tangent along the counter edge; plates stand on edge at the back.
    const tx = iz !== 0 ? 1 : 0;
    const tz = iz !== 0 ? 0 : 1;
    for (let k = 0; k < 4; k++) {
      const p = new THREE.Mesh(GEO.plate, MAT.plate);
      const d = -0.18 + k * 0.12;
      p.position.set(-ix * 0.3 + tx * d, 0.26, -iz * 0.3 + tz * d);
      p.rotation.set(tz ? Math.PI / 2 : 0, 0, tx ? Math.PI / 2 : 0);
      p.scale.setScalar(0.75);
      p.visible = false;
      rack.push(p);
      s.add(p);
    }
    this.looks.set(t.index, { stack, rack });
    return shadowed(s);
  }

  private planter(t: Tile): THREE.Group {
    const p = new THREE.Group();
    p.position.set(t.x, COUNTER_H, t.z);
    const soilMat = this.own(std(0xb08a62, { roughness: 1 }));
    const soil = new THREE.Mesh(GEO.soil, soilMat);
    soil.position.y = 0.0;
    const sprout = new THREE.Group();
    for (const a of [-0.45, 0, 0.45]) {
      const leaf = new THREE.Mesh(GEO.sproutLeaf, MAT.leaf);
      leaf.position.set(a * 0.2, 0.2, 0);
      leaf.rotation.z = -a * 0.9;
      sprout.add(leaf);
    }
    const carrot = new THREE.Mesh(GEO.carrotTop, std(0xf28c28, { roughness: 0.5 }));
    this.disposables.push(carrot.material as THREE.Material);
    carrot.rotation.x = Math.PI;
    carrot.position.y = 0.04;
    carrot.visible = false;
    sprout.add(carrot);
    // Ripe basil: a bushy top instead of a carrot.
    const bush = new THREE.Group();
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const leaf = new THREE.Mesh(GEO.bushLeaf, MAT.basil);
      leaf.position.set(Math.cos(a) * 0.12, 0.42 + (k % 2) * 0.08, Math.sin(a) * 0.12);
      leaf.scale.set(1, 0.45, 0.7);
      bush.add(leaf);
    }
    bush.visible = false;
    sprout.add(bush);
    sprout.position.y = 0.03;
    sprout.visible = false;
    // Fertiliser pellets on the soil.
    const pellets = new THREE.Group();
    for (let k = 0; k < 7; k++) {
      const pel = new THREE.Mesh(GEO.pellet, MAT.pellet);
      pel.position.set(Math.cos(k * 2.3) * (0.15 + (k % 3) * 0.08), 0.04, Math.sin(k * 2.3) * (0.15 + (k % 3) * 0.08));
      pellets.add(pel);
    }
    pellets.visible = false;
    p.add(soil, sprout, pellets);
    this.looks.set(t.index, { soilMat, sprout, carrot, bush, pellets });
    return shadowed(p);
  }

  /** A brick pizza oven: half dome over the back of the deck, glowing while it bakes. */
  private oven(t: Tile): THREE.Group {
    const o = new THREE.Group();
    o.position.set(t.x, COUNTER_H, t.z);
    const [ix, iz] = this.inward(t);
    const dome = new THREE.Mesh(GEO.dome, MAT.brick);
    dome.rotation.y = Math.atan2(-ix, -iz);
    const chimney = new THREE.Mesh(GEO.chimney, MAT.brick);
    chimney.position.set(-ix * 0.25, 0.48, -iz * 0.25);
    const flameMat = this.own(std(0xff8a3a, { emissive: 0xff5a1a, emissiveIntensity: 1.2, roughness: 0.6 }));
    const flame = new THREE.Mesh(GEO.glow, flameMat);
    flame.rotation.x = -Math.PI / 2;
    flame.position.y = 0.012;
    flame.visible = false;
    o.add(dome, chimney, flame);
    this.looks.set(t.index, { flame, flameMat });
    return shadowed(o);
  }

  /** A stack of split logs. */
  private woodpile(t: Tile): THREE.Group {
    const p = new THREE.Group();
    p.position.set(t.x, COUNTER_H, t.z);
    const geo = this.own(new THREE.CylinderGeometry(0.11, 0.11, 0.72, 8));
    const bark = this.own(std(0xb9824f, { roughness: 0.95 }));
    for (const [x, y] of [[-0.23, 0.11], [0, 0.11], [0.23, 0.11], [-0.115, 0.31], [0.115, 0.31], [0, 0.5]]) {
      const l = new THREE.Mesh(geo, bark);
      l.rotation.x = Math.PI / 2;
      l.position.set(x, y, 0);
      p.add(l);
    }
    return shadowed(p);
  }

  /** Compost bin: soil rises as scraps go in; fertiliser bags wait on top. */
  private compost(t: Tile): THREE.Group {
    const c = new THREE.Group();
    c.position.set(t.x, COUNTER_H, t.z);
    const fill = new THREE.Mesh(GEO.fill, MAT.soil);
    fill.visible = false;
    c.add(fill);
    const stack: THREE.Mesh[] = [];
    for (let k = 0; k < 3; k++) {
      const sack = new THREE.Mesh(GEO.sack, MAT.sack);
      sack.position.set(-0.2 + k * 0.2, 0.32, (k % 2) * 0.12 - 0.06);
      sack.scale.set(1, 1.15, 0.85);
      sack.visible = false;
      stack.push(sack);
      c.add(sack);
    }
    // A sprout sign so it reads as "compost", not "bin".
    const leaf = new THREE.Mesh(GEO.sproutLeaf, MAT.leaf);
    const [ix, iz] = this.inward(t);
    leaf.position.set(-ix * 0.36, 0.25, -iz * 0.36);
    c.add(leaf);
    this.looks.set(t.index, { stack, fill });
    return shadowed(c);
  }

  private bar(t: Tile): ProgressBar {
    const group = new THREE.Group();
    group.position.set(t.x, COUNTER_H + 1.0, t.z);
    const bg = new THREE.Mesh(GEO.barBg, new THREE.MeshBasicMaterial({ color: 0x1d1b22, depthTest: false, toneMapped: false }));
    const mat = this.own(new THREE.MeshBasicMaterial({ color: 0x6ee06a, depthTest: false, toneMapped: false }));
    this.disposables.push(bg.material as THREE.Material);
    const fill = new THREE.Mesh(GEO.barFill, mat);
    bg.renderOrder = 10;
    fill.renderOrder = 11;
    group.add(bg, fill);
    group.visible = false;
    return { group, fill, mat };
  }

  private plateStack(t: Tile, n: number, m: THREE.Material): THREE.Group {
    const s = new THREE.Group();
    s.position.set(t.x, COUNTER_H, t.z);
    const stack: THREE.Mesh[] = [];
    for (let k = 0; k < n; k++) {
      const p = new THREE.Mesh(GEO.plate, m);
      p.position.y = 0.03 + k * 0.055;
      stack.push(p);
      s.add(p);
    }
    this.looks.set(t.index, { stack });
    return shadowed(s);
  }

  private returnHatch(t: Tile): THREE.Group {
    const s = this.plateStack(t, 6, MAT.dirty);
    const [ix, iz] = this.inward(t);
    const hatch = new THREE.Mesh(this.own(new THREE.BoxGeometry(iz ? 0.9 : 0.12, 0.7, iz ? 0.12 : 0.9)), MAT.hatch);
    hatch.position.set(-ix * 0.45, 0.35, -iz * 0.45);
    s.add(shadowed(hatch));
    return s;
  }

  private servePass(t: Tile): THREE.Group {
    const s = new THREE.Group();
    s.position.set(t.x, COUNTER_H, t.z);
    const [ix, iz] = this.inward(t);
    const arrow = new THREE.Mesh(this.own(new THREE.ConeGeometry(0.2, 0.36, 3)), MAT.arrow);
    arrow.scale.set(1, 1, 0.3);
    // Point the arrow out of the kitchen.
    arrow.rotation.x = Math.PI / 2;
    const holder = new THREE.Group();
    holder.add(arrow);
    holder.rotation.y = Math.atan2(-ix, -iz);
    holder.position.set(-ix * 0.12, 0.04, -iz * 0.12);
    s.add(holder);
    return s;
  }

  private bin(t: Tile): THREE.Group {
    const b = new THREE.Group();
    b.position.set(t.x, 0, t.z);
    const body = new THREE.Mesh(this.own(new THREE.CylinderGeometry(0.36, 0.3, 0.8, 20)), MAT.bin);
    body.position.y = 0.4;
    const rim = new THREE.Mesh(this.own(new THREE.TorusGeometry(0.35, 0.04, 8, 24)), MAT.dark);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.8;
    const hole = new THREE.Mesh(this.own(new THREE.CircleGeometry(0.33, 20)), MAT.dark);
    hole.rotation.x = -Math.PI / 2;
    hole.position.y = 0.79;
    b.add(body, rim, hole);
    return shadowed(b);
  }

  private walls(): void {
    const g = this.group;
    const backZ = this.cz(0) - 0.65;
    const wallMat = this.def.theme ? this.own(std(this.def.theme.wall, { roughness: 0.9 })) : MAT.wall;
    const back = new THREE.Mesh(this.own(new THREE.BoxGeometry(this.w + 0.6, 2.6, 0.3)), wallMat);
    back.position.set(0, 1.2, backZ);
    const sideGeo = this.own(new THREE.BoxGeometry(0.3, 1.3, this.h + 0.6));
    const left = new THREE.Mesh(sideGeo, wallMat);
    left.position.set(-this.w / 2 - 0.15, 0.55, -0.15);
    const right = left.clone();
    right.position.x = this.w / 2 + 0.15;
    // Honey-wood caps along the wall tops, like the rim of a toy box.
    const capBack = new THREE.Mesh(this.own(new RoundedBoxGeometry(this.w + 0.8, 0.14, 0.42, 1, 0.04)), MAT.trim);
    capBack.position.set(0, 2.55, backZ);
    const capGeo = this.own(new RoundedBoxGeometry(0.42, 0.14, this.h + 0.7, 1, 0.04));
    const capL = new THREE.Mesh(capGeo, MAT.trim);
    capL.position.set(left.position.x, 1.22, -0.15);
    const capR = capL.clone();
    capR.position.x = right.position.x;
    g.add(shadowed(back), shadowed(left), shadowed(right), shadowed(capBack), shadowed(capL), shadowed(capR));

    // Two shelves of jars on the back wall: one instanced draw for 40 jars.
    const shelfGeo = this.own(new THREE.BoxGeometry(this.w - 2, 0.06, 0.32));
    const shelfY = [1.55, 2.1];
    for (const y of shelfY) {
      const shelf = new THREE.Mesh(shelfGeo, MAT.shelf);
      shelf.position.set(0, y, backZ + 0.3);
      g.add(shadowed(shelf));
    }
    const rand = rng(this.def.id.length * 7 + 42);
    const palette = [0xf4a259, 0x8cb369, 0xf4e285, 0xbc4b51, 0x5b8e7d, 0x9ad1d4, 0xe8a0bf];
    const jars = new THREE.InstancedMesh(this.own(new THREE.CylinderGeometry(0.09, 0.09, 1, 14)), MAT.shinyWhite, 40);
    const pos = new THREE.Vector3();
    const scale = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const m4 = new THREE.Matrix4();
    const col = new THREE.Color();
    for (let k = 0; k < 40; k++) {
      const row = k % 2;
      const h = 0.16 + rand() * 0.16;
      pos.set(-(this.w - 3) / 2 + (k >> 1) * ((this.w - 3) / 19) + (rand() - 0.5) * 0.12, shelfY[row] + 0.03 + h / 2, backZ + 0.28);
      scale.set(0.8 + rand() * 0.5, h, 0.8 + rand() * 0.5);
      jars.setMatrixAt(k, m4.compose(pos, q, scale));
      jars.setColorAt(k, col.setHex(palette[Math.floor(rand() * palette.length)]));
    }
    g.add(shadowed(jars));
  }

  /** The garden around the kitchen: a picket fence, low-poly trees and raised beds. */
  private dining(): void {
    const g = this.group;
    const m4 = new THREE.Matrix4();
    const front = this.cz(this.h - 1) + 2.2;
    const back = this.cz(0) - 1.2;
    const half = this.w / 2 + 1.6;

    // Picket fence on three sides: every post in one draw, rails in another.
    const posts: [number, number][] = [];
    for (let x = -half; x <= half + 0.01; x += 0.55) posts.push([x, front]);
    for (let z = back; z < front; z += 0.55) posts.push([-half, z], [half, z]);
    const postGeo = this.own(new THREE.BoxGeometry(0.16, 0.62, 0.07));
    const pickets = new THREE.InstancedMesh(postGeo, MAT.fence, posts.length);
    posts.forEach(([x, z], k) => pickets.setMatrixAt(k, m4.makeTranslation(x, 0.31, z)));
    const railX = this.own(new THREE.BoxGeometry(half * 2, 0.07, 0.05));
    const railZ = this.own(new THREE.BoxGeometry(0.05, 0.07, front - back));
    const rails = new THREE.InstancedMesh(railX, MAT.trim, 2);
    rails.setMatrixAt(0, m4.makeTranslation(0, 0.2, front - 0.06));
    rails.setMatrixAt(1, m4.makeTranslation(0, 0.45, front - 0.06));
    const sideRails = new THREE.InstancedMesh(railZ, MAT.trim, 4);
    [-half + 0.06, half - 0.06].forEach((x, s) => {
      sideRails.setMatrixAt(s * 2, m4.makeTranslation(x, 0.2, (front + back) / 2));
      sideRails.setMatrixAt(s * 2 + 1, m4.makeTranslation(x, 0.45, (front + back) / 2));
    });
    g.add(shadowed(pickets), shadowed(rails), shadowed(sideRails));

    // Two raised garden beds in front, with a few sprouting rows.
    const bedGeo = this.own(new RoundedBoxGeometry(2.6, 0.32, 0.9, 1, 0.05));
    const bedSoil = this.own(new THREE.BoxGeometry(2.4, 0.04, 0.72));
    const sprout = this.own(new THREE.ConeGeometry(0.09, 0.26, 5));
    const sprouts = new THREE.InstancedMesh(sprout, MAT.leaf, 16);
    [-3.4, 3.4].forEach((x, s) => {
      const bed = new THREE.Mesh(bedGeo, MAT.crate);
      bed.position.set(x, 0.16, front - 1.0);
      const soil = new THREE.Mesh(bedSoil, MAT.soil);
      soil.position.set(x, 0.33, front - 1.0);
      g.add(shadowed(bed), shadowed(soil, false));
      for (let k = 0; k < 8; k++) {
        sprouts.setMatrixAt(s * 8 + k, m4.makeTranslation(x - 1 + (k % 4) * 0.66, 0.45, front - 1.18 + Math.floor(k / 4) * 0.36));
      }
    });
    g.add(shadowed(sprouts));

    // Low-poly trees at the four outer corners.
    const trunkGeo = this.own(new THREE.CylinderGeometry(0.1, 0.14, 0.7, 7));
    const crownGeo = this.own(new THREE.IcosahedronGeometry(0.55, 0));
    for (const [x, zz] of [
      [-this.w / 2 - 1, this.cz(0) - 0.2],
      [this.w / 2 + 1, this.cz(0) - 0.2],
      [-this.w / 2 - 1, this.cz(this.h - 1) + 0.6],
      [this.w / 2 + 1, this.cz(this.h - 1) + 0.6],
    ]) {
      const tree = new THREE.Group();
      tree.position.set(x, 0, zz);
      const trunk = new THREE.Mesh(trunkGeo, MAT.trunk);
      trunk.position.y = 0.35;
      const crown = new THREE.Mesh(crownGeo, MAT.leaf);
      crown.position.y = 1.0;
      crown.scale.set(1, 1.15, 1);
      crown.rotation.y = x * 0.7;
      tree.add(trunk, crown);
      g.add(shadowed(tree));
    }
  }
}
