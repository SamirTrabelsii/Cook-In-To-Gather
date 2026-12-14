import * as THREE from 'three';

const MAX = 384;

/** A fixed pool of particles in one instanced draw call: no allocation while playing. */
export class Particles {
  readonly mesh: THREE.InstancedMesh;
  private p = new Float32Array(MAX * 3);
  private v = new Float32Array(MAX * 3);
  private life = new Float32Array(MAX);
  private max = new Float32Array(MAX);
  private size = new Float32Array(MAX);
  private grav = new Float32Array(MAX);
  private next = 0;
  private dirty = true;
  private m = new THREE.Matrix4();
  private c = new THREE.Color();

  constructor() {
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.7 }), MAX);
    this.mesh.frustumCulled = false;
    this.m.makeScale(0, 0, 0);
    for (let k = 0; k < MAX; k++) {
      this.mesh.setMatrixAt(k, this.m);
      this.mesh.setColorAt(k, this.c.setHex(0xffffff));
    }
  }

  /** grav < 0 makes particles float up (steam, smoke). */
  burst(x: number, y: number, z: number, color: number, count: number, speed: number, up = 2.2, size = 0.07, grav = 9): void {
    for (let n = 0; n < count; n++) {
      const k = this.next;
      this.next = (k + 1) % MAX;
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.6);
      this.p[k * 3] = x;
      this.p[k * 3 + 1] = y;
      this.p[k * 3 + 2] = z;
      this.v[k * 3] = Math.cos(a) * s;
      this.v[k * 3 + 1] = up * (0.5 + Math.random() * 0.8);
      this.v[k * 3 + 2] = Math.sin(a) * s;
      this.life[k] = this.max[k] = 0.45 + Math.random() * 0.35;
      this.size[k] = size * (0.7 + Math.random() * 0.6);
      this.grav[k] = grav;
      if (grav < 0) this.life[k] = this.max[k] = 0.9 + Math.random() * 0.6;
      this.mesh.setColorAt(k, this.c.setHex(color));
    }
    this.mesh.instanceColor!.needsUpdate = true;
  }

  update(dt: number): void {
    let any = false;
    const { p, v } = this;
    for (let k = 0; k < MAX; k++) {
      if (this.life[k] <= 0) continue;
      any = true;
      this.life[k] -= dt;
      if (this.life[k] <= 0) {
        this.mesh.setMatrixAt(k, this.m.makeScale(0, 0, 0));
        continue;
      }
      const i = k * 3;
      v[i + 1] -= this.grav[k] * dt;
      if (this.grav[k] < 0) {
        v[i] *= 1 - dt * 2;
        v[i + 2] *= 1 - dt * 2;
        v[i + 1] = Math.min(v[i + 1], 1.2);
      }
      p[i] += v[i] * dt;
      p[i + 1] += v[i + 1] * dt;
      p[i + 2] += v[i + 2] * dt;
      if (p[i + 1] < 0.03) {
        p[i + 1] = 0.03;
        v[i + 1] *= -0.35;
        v[i] *= 0.7;
        v[i + 2] *= 0.7;
      }
      const f = this.life[k] / this.max[k];
      // Steam and smoke swell as they rise; everything else shrinks away.
      const s = this.grav[k] < 0 ? this.size[k] * (1 + (1 - f) * 1.5) * Math.min(1, f * 3) : this.size[k] * Math.min(1, f * 1.6);
      this.m.makeScale(s, s, s).setPosition(p[i], p[i + 1], p[i + 2]);
      this.mesh.setMatrixAt(k, this.m);
    }
    if (any || this.dirty) this.mesh.instanceMatrix.needsUpdate = true;
    this.dirty = any;
  }
}
