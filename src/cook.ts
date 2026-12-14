import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ControlState, DeviceId } from './input';
import type { Level } from './level';
import type { Item, Tile } from './types';

/** Player colours from the toybox palette: vermilion, toy blue, honey, plum. */
export const COOK_COLORS = [0xe8632b, 0x3fa9e8, 0xf2b23a, 0x9b6bd6] as const;
export const RADIUS = 0.34;
const SPEED = 4.3;
const ACCEL = 16;
const DASH_SPEED = 11;
const DASH_TIME = 0.13;
const DASH_COOLDOWN = 0.45;

const GEO = {
  body: new THREE.CapsuleGeometry(0.25, 0.2, 4, 14),
  head: new THREE.SphereGeometry(0.27, 18, 12),
  // Full wrap, so the player colour reads from behind and from above too.
  apron: new THREE.CylinderGeometry(0.262, 0.285, 0.3, 16, 1, true),
  eye: new THREE.SphereGeometry(0.04, 10, 8),
  cheek: new THREE.SphereGeometry(0.045, 8, 6),
  scarf: new THREE.TorusGeometry(0.2, 0.05, 8, 20),
  hat: new THREE.CylinderGeometry(0.13, 0.12, 0.13, 14),
  puff: new THREE.SphereGeometry(0.16, 12, 8),
  band: new THREE.CylinderGeometry(0.14, 0.135, 0.09, 14),
  stem: new THREE.CylinderGeometry(0.02, 0.025, 0.14, 6),
  leaf: new THREE.SphereGeometry(0.1, 10, 6),
  hand: new THREE.SphereGeometry(0.08, 12, 8),
  marker: new THREE.RingGeometry(0.56, 0.66, 4, 1),
};
/** Colour-blind help: each player also has a shape (circle, square, triangle, star), in this order. */
export const PLAYER_SHAPES = ['circle', 'square', 'triangle', 'star'] as const;
/** The same shapes as text, for the HUD. */
export const SHAPE_GLYPHS = ['●', '■', '▲', '★'] as const;

/** Corner points of a player's shape, radius 1, pointing away from the camera. */
function shapePoints(k: number): THREE.Vector2[] {
  const pts: THREE.Vector2[] = [];
  const shape = PLAYER_SHAPES[k];
  if (shape === 'circle') for (let a = 0; a < 28; a++) pts.push(new THREE.Vector2(Math.cos((a / 28) * Math.PI * 2), Math.sin((a / 28) * Math.PI * 2)));
  else if (shape === 'square') pts.push(new THREE.Vector2(0.82, 0.82), new THREE.Vector2(-0.82, 0.82), new THREE.Vector2(-0.82, -0.82), new THREE.Vector2(0.82, -0.82));
  else if (shape === 'triangle') for (let a = 0; a < 3; a++) pts.push(new THREE.Vector2(Math.cos(Math.PI / 2 + (a * Math.PI * 2) / 3) * 1.12, Math.sin(Math.PI / 2 + (a * Math.PI * 2) / 3) * 1.12 - 0.12));
  else for (let a = 0; a < 10; a++) {
    const r = a % 2 ? 0.5 : 1.15;
    pts.push(new THREE.Vector2(Math.cos(Math.PI / 2 + (a * Math.PI) / 5) * r, Math.sin(Math.PI / 2 + (a * Math.PI) / 5) * r));
  }
  return pts;
}
/** A flat outline of a player's shape: `size` across, `width` thick. */
function shapeOutline(k: number, size: number, width: number): THREE.BufferGeometry {
  const outer = shapePoints(k).map((p) => p.clone().multiplyScalar(size));
  const inner = shapePoints(k).map((p) => p.clone().multiplyScalar(Math.max(0.1, size - width * (PLAYER_SHAPES[k] === 'star' ? 2.2 : PLAYER_SHAPES[k] === 'triangle' ? 1.9 : 1))));
  const s = new THREE.Shape(outer);
  s.holes.push(new THREE.Path(inner.reverse()));
  return new THREE.ShapeGeometry(s);
}
/** Shape rings under the cooks' feet, and target markers in the same shape (shared by all cooks). */
const SHAPE_RING = PLAYER_SHAPES.map((_, k) => shapeOutline(k, 0.42, 0.07));
const SHAPE_MARKER = PLAYER_SHAPES.map((_, k) => shapeOutline(k, 0.5, 0.08));

/** Place a shared geometry and return a moved copy (for merging parts that never move apart). */
function placed(geo: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1, parent?: THREE.Matrix4): THREE.BufferGeometry {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(sx, sy, sz));
  if (parent) m.premultiply(parent);
  return geo.clone().applyMatrix4(m);
}
/** The small chef hat is worn to one side. */
const HAT_AT = new THREE.Matrix4().compose(new THREE.Vector3(-0.15, 1.02, -0.02), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.45)), new THREE.Vector3(1, 1, 1));
/**
 * Phones: the parts of a cook that never move apart are merged, one mesh per material
 * (wooden body, painted apron + scarf + hat band, cheeks, hat). Same look, 5 fewer draw calls per cook.
 */
const MERGED = {
  skin: mergeGeometries([placed(GEO.body, 0, 0.36, 0), placed(GEO.head, 0, 0.8, 0)])!,
  paint: mergeGeometries([placed(GEO.apron, 0, 0.33, 0), placed(GEO.scarf, 0, 0.57, 0, Math.PI / 2), placed(GEO.band, 0, -0.04, 0, 0, 0, 1, 1, 1, HAT_AT)])!,
  cheeks: mergeGeometries([placed(GEO.cheek, -0.15, 0.75, 0.22, 0, 0, 1, 0.7, 0.4), placed(GEO.cheek, 0.15, 0.75, 0.22, 0, 0, 1, 0.7, 0.4)])!,
  hat: mergeGeometries([placed(GEO.hat, 0, 0, 0, 0, 0, 1, 1, 1, HAT_AT), placed(GEO.puff, 0, 0.12, 0, 0, 0, 1, 0.8, 1, HAT_AT)])!,
};
const MAT = {
  wood: new THREE.MeshStandardMaterial({ color: 0xe4be8e, roughness: 0.6 }),
  eye: new THREE.MeshStandardMaterial({ color: 0x3b2418, roughness: 0.3 }),
  cheek: new THREE.MeshStandardMaterial({ color: 0xf2a08a, roughness: 0.8 }),
  hat: new THREE.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.7 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x5cb544, roughness: 0.6 }),
};

/** One "sprout" cook: a round character with a leaf on top. */
export class Cook {
  readonly root = new THREE.Group();
  /** Held items are parented here so they follow the hands. */
  readonly hold = new THREE.Group();
  /** Square that shows which counter this cook is facing. */
  readonly marker: THREE.Mesh;
  /** The player's shape on the floor around the cook (colour-blind help). */
  readonly ring: THREE.Mesh;
  /** Preallocated input state, filled each tick. */
  readonly ctl: ControlState = { mx: 0, mz: 0, grab: false, use: false, dash: false, swap: false, ping: false };
  readonly color: number;
  private readonly body = new THREE.Group();
  private readonly handL: THREE.Mesh;
  private readonly handR: THREE.Mesh;
  private readonly eyes: THREE.Mesh[];
  private readonly leaves: THREE.Mesh[];
  /** 1 → 0 bounce when picking up or putting down. */
  private squash = 0;
  private lastHeld: Item | null = null;
  /** 1 → 0 happy hop after serving an order. */
  private hopT = 0;
  private blinkIn = 2 + Math.random() * 3;

  x = 0;
  z = 0;
  prevX = 0;
  prevZ = 0;
  vx = 0;
  vz = 0;
  dirX = 0;
  dirZ = 1;
  angle = 0;
  /** Visual offset left over after a network correction; fades out so fixes don't look like jumps. */
  offX = 0;
  offZ = 0;
  moving = 0;
  dashT = 0;
  dashCd = 0;
  animT = 0;
  chopping = false;
  chopTick = 0;
  held: Item | null = null;
  target: Tile | null = null;
  control: DeviceId | 'bot' = 'bot';
  active = true;
  /** Solo play: the player's second cook, waiting until they swap to it. */
  idle = false;
  /** Simulation tick when a player took this seat. */
  joinTick = -1000;
  /** Last horizontal menu direction, so holding a stick moves the selection only once. */
  menuX = 0;
  bot = { tx: 0, tz: 0, wait: 0, timer: 0 };

  constructor(readonly index: number) {
    this.color = COOK_COLORS[index];
    // A wooden peg toy: body and head in pale wood, the player's colour on the apron, scarf and hat band.
    const paint = new THREE.MeshStandardMaterial({ color: this.color, roughness: 0.55, side: THREE.DoubleSide });
    const skin = MAT.wood;

    // Body and head, apron + scarf + hat band, cheeks, and the small chef hat worn to one side
    // (so the sprout stays visible on top): each is one merged mesh.
    const trunk = new THREE.Mesh(MERGED.skin, skin);
    const painted = new THREE.Mesh(MERGED.paint, paint);
    const cheeks = new THREE.Mesh(MERGED.cheeks, MAT.cheek);
    const hat = new THREE.Mesh(MERGED.hat, MAT.hat);
    const eyeL = new THREE.Mesh(GEO.eye, MAT.eye);
    eyeL.position.set(-0.09, 0.83, 0.245);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.09;
    const stem = new THREE.Mesh(GEO.stem, MAT.leaf);
    stem.position.set(0.06, 1.1, 0);
    const leafA = new THREE.Mesh(GEO.leaf, MAT.leaf);
    leafA.scale.set(1, 0.3, 0.55);
    leafA.position.set(0.0, 1.19, 0);
    leafA.rotation.z = 0.5;
    const leafB = leafA.clone();
    leafB.position.x = 0.14;
    leafB.rotation.z = -0.5;
    this.body.add(trunk, painted, cheeks, hat, eyeL, eyeR, stem, leafA, leafB);
    this.eyes = [eyeL, eyeR];
    this.leaves = [leafA, leafB];

    this.handL = new THREE.Mesh(GEO.hand, skin);
    this.handR = new THREE.Mesh(GEO.hand, skin);
    this.hold.position.set(0, 0.6, 0.44);
    this.root.add(this.body, this.handL, this.handR, this.hold);
    this.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });

    const flat = new THREE.MeshBasicMaterial({ color: this.color, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false });
    this.marker = new THREE.Mesh(GEO.marker, flat);
    this.marker.rotation.set(-Math.PI / 2, 0, Math.PI / 4);
    this.marker.visible = false;
    // Colour-blind help: the player's shape on the floor around the cook (hidden unless turned on).
    this.ring = new THREE.Mesh(SHAPE_RING[index], flat);
    this.ring.rotation.set(-Math.PI / 2, 0, Math.PI); // the triangle and star point the way the cook faces
    this.ring.position.y = 0.025;
    this.ring.renderOrder = 1;
    this.ring.visible = false;
    this.root.add(this.ring);
  }

  /** Colour-blind help on or off: a shape ring under the cook, and the target marker in the same shape. */
  showShape(on: boolean): void {
    this.ring.visible = on;
    this.marker.geometry = on ? SHAPE_MARKER[this.index] : GEO.marker;
    this.marker.rotation.z = on ? 0 : Math.PI / 4;
  }

  place(x: number, z: number): void {
    this.x = this.prevX = x;
    this.z = this.prevZ = z;
    this.vx = this.vz = 0;
    this.dirX = 0;
    this.dirZ = 1;
  }

  /** A small happy hop (only a look: it doesn't move the cook in the rules). */
  hop(): void {
    this.hopT = 1;
  }

  /** One fixed simulation tick. Returns true when a dash starts. */
  move(ctl: ControlState, level: Level, dt: number): boolean {
    const m = Math.hypot(ctl.mx, ctl.mz);
    if (m > 0.15) {
      this.dirX = ctl.mx / m;
      this.dirZ = ctl.mz / m;
    }
    this.dashCd = Math.max(0, this.dashCd - dt);
    let dashed = false;
    if (ctl.dash && this.dashCd <= 0) {
      this.dashT = DASH_TIME;
      this.dashCd = DASH_COOLDOWN;
      dashed = true;
    }
    if (this.dashT > 0) {
      this.dashT -= dt;
      this.vx = this.dirX * DASH_SPEED;
      this.vz = this.dirZ * DASH_SPEED;
    } else {
      const k = Math.min(1, ACCEL * dt);
      this.vx += (ctl.mx * SPEED - this.vx) * k;
      this.vz += (ctl.mz * SPEED - this.vz) * k;
    }
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.collide(level);
    this.collide(level);
    this.moving = Math.min(1, Math.hypot(this.vx, this.vz) / SPEED);
    return dashed;
  }

  /** Push the cook (a circle) out of solid tiles (squares). */
  collide(level: Level): void {
    const ci = Math.round(this.x + (level.w - 1) / 2);
    const cj = Math.round(this.z + (level.h - 1) / 2);
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        const i = ci + di;
        const j = cj + dj;
        if (!level.solid(i, j)) continue;
        const cx = level.cx(i);
        const cz = level.cz(j);
        const nx = Math.max(cx - 0.5, Math.min(this.x, cx + 0.5));
        const nz = Math.max(cz - 0.5, Math.min(this.z, cz + 0.5));
        let dx = this.x - nx;
        let dz = this.z - nz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= RADIUS * RADIUS) continue;
        if (d2 > 1e-9) {
          const d = Math.sqrt(d2);
          dx /= d;
          dz /= d;
          this.x += dx * (RADIUS - d);
          this.z += dz * (RADIUS - d);
        } else {
          // Centre is inside the tile: leave by the nearest side.
          const ox = this.x - cx;
          const oz = this.z - cz;
          if (Math.abs(ox) > Math.abs(oz)) {
            dx = Math.sign(ox) || 1;
            dz = 0;
            this.x = cx + dx * (0.5 + RADIUS);
          } else {
            dx = 0;
            dz = Math.sign(oz) || 1;
            this.z = cz + dz * (0.5 + RADIUS);
          }
        }
        const vn = this.vx * dx + this.vz * dz;
        if (vn < 0) {
          this.vx -= vn * dx;
          this.vz -= vn * dz;
        }
      }
    }
  }

  /** The solid tile in front of the cook, if any. */
  findTarget(level: Level): Tile | null {
    const px = this.x + this.dirX * 0.75;
    const pz = this.z + this.dirZ * 0.75;
    const ci = Math.round(px + (level.w - 1) / 2);
    const cj = Math.round(pz + (level.h - 1) / 2);
    let best: Tile | null = null;
    let bestD = 0.72;
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        const t = level.tile(ci + di, cj + dj);
        if (!t || !t.solid) continue;
        const d = (t.x - px) ** 2 + (t.z - pz) ** 2;
        if (d < bestD) {
          bestD = d;
          best = t;
        }
      }
    }
    return best;
  }

  /** Visual update, once per rendered frame; alpha interpolates between ticks. */
  render(alpha: number, dt: number): void {
    const fade = Math.exp(-dt * 10);
    this.offX *= fade;
    this.offZ *= fade;
    this.root.position.set(
      this.prevX + (this.x - this.prevX) * alpha + this.offX,
      0,
      this.prevZ + (this.z - this.prevZ) * alpha + this.offZ,
    );
    let d = Math.atan2(this.dirX, this.dirZ) - this.angle;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.angle += d * Math.min(1, dt * 16);
    this.root.rotation.y = this.angle;

    this.animT += dt;
    const walk = this.moving;
    const bob = Math.abs(Math.sin(this.animT * 11)) * 0.07 * walk;
    const dashing = this.dashT > 0;
    if (this.held !== this.lastHeld) {
      this.lastHeld = this.held;
      this.squash = 1;
    }
    this.squash = Math.max(0, this.squash - dt * 5);
    const sq = Math.sin(this.squash * Math.PI) * 0.12;
    // Happy hop: a quick crouch, a jump with a little stretch, and a soft landing.
    this.hopT = Math.max(0, this.hopT - dt * 2.6);
    const h = 1 - this.hopT;
    const jump = this.hopT > 0 && h > 0.15 ? Math.sin(((h - 0.15) / 0.85) * Math.PI) : 0;
    const crouch = this.hopT > 0 && h <= 0.15 ? Math.sin((h / 0.15) * Math.PI) * 0.1 : 0;
    const hop = jump * 0.32;
    const stretch = jump * 0.08 - crouch;
    this.body.position.y = bob + hop;
    this.body.scale.set((dashing ? 1.1 : 1) + sq - stretch * 0.5, (dashing ? 0.88 : 1) - sq + stretch, (dashing ? 1.1 : 1) + sq - stretch * 0.5);
    this.body.rotation.x = walk * 0.12 + (dashing ? 0.25 : 0);

    // Leaves sway with movement; eyes blink now and then.
    const sway = Math.sin(this.animT * (walk > 0.1 ? 14 : 2.5) + this.index) * (0.1 + walk * 0.25);
    this.leaves[0].rotation.z = 0.5 + sway;
    this.leaves[1].rotation.z = -0.5 + sway;
    this.blinkIn -= dt;
    const blink = this.blinkIn < 0.12 ? 0.15 : 1;
    if (this.blinkIn < 0) this.blinkIn = 2 + Math.random() * 4;
    // A waiting cook dozes: eyes shut, gently breathing.
    for (const e of this.eyes) e.scale.y = this.idle ? 0.12 : blink;
    if (this.idle) this.body.scale.y *= 1 + Math.sin(this.animT * 2.2) * 0.025;

    const swing = Math.sin(this.animT * 11) * 0.12 * walk;
    if (this.held) {
      this.handL.position.set(-0.2, 0.55 + bob, 0.36);
      this.handR.position.set(0.2, 0.55 + bob, 0.36);
    } else if (this.chopping) {
      const c = Math.abs(Math.sin(this.animT * 22));
      this.handL.position.set(-0.3, 0.45 + bob, 0.15);
      this.handR.position.set(0.14, 0.62 + c * 0.18, 0.42);
    } else {
      this.handL.position.set(-0.33, 0.42 + bob, 0.05 + swing);
      this.handR.position.set(0.33, 0.42 + bob, 0.05 - swing);
    }
    this.hold.position.y = 0.6 + bob + hop;
    if (hop > 0) {
      // Hands up for joy.
      this.handL.position.y += hop + jump * 0.25;
      this.handR.position.y += hop + jump * 0.25;
    }
  }
}

/** Cooks bump into each other instead of overlapping. */
export function separateCooks(cooks: Cook[], level: Level): void {
  const min = RADIUS * 2;
  for (let a = 0; a < cooks.length; a++) {
    const A = cooks[a];
    if (!A.active) continue;
    for (let b = a + 1; b < cooks.length; b++) {
      const B = cooks[b];
      if (!B.active) continue;
      const dx = B.x - A.x;
      const dz = B.z - A.z;
      const d2 = dx * dx + dz * dz;
      if (d2 >= min * min || d2 < 1e-9) continue;
      const d = Math.sqrt(d2);
      const push = (min - d) / 2 / d;
      A.x -= dx * push;
      A.z -= dz * push;
      B.x += dx * push;
      B.z += dz * push;
      A.collide(level);
      B.collide(level);
    }
  }
}
