import * as THREE from 'three';

/** Extra animated objects on top of the kitchen, to find where the browser starts to struggle. */
export const STRESS_LEVELS = [0, 250, 1000, 3000];

const GEOS = [
  new THREE.SphereGeometry(0.14, 16, 12),
  new THREE.IcosahedronGeometry(0.16, 1),
  new THREE.CylinderGeometry(0.09, 0.09, 0.26, 14),
  new THREE.CylinderGeometry(0.17, 0.14, 0.18, 18),
];
const BASE_Y = [0.14, 0.16, 0.13, 0.09];
const MATS = [
  new THREE.MeshStandardMaterial({ color: 0xe8483a, roughness: 0.4 }),
  new THREE.MeshStandardMaterial({ color: 0x7ccf6a, roughness: 0.75, flatShading: true }),
  new THREE.MeshStandardMaterial({ color: 0x8fd3ff, roughness: 0.15 }),
  new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.35, metalness: 0.6 }),
];

interface Prop {
  x: number;
  y: number;
  z: number;
  phase: number;
  spin: number;
  kind: number;
}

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

export class Stress {
  readonly group = new THREE.Group();
  levelIndex = 0;
  /** false: one Mesh (one draw call) per object. true: one InstancedMesh per shape. */
  instanced = false;
  private props: Prop[] = [];
  private meshes: THREE.Mesh[] = [];
  private inst: THREE.InstancedMesh[] = [];
  private counts = new Int32Array(GEOS.length);
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private pos = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);

  constructor(minX: number, maxX: number, minZ: number, maxZ: number) {
    const r = rng(7);
    const max = STRESS_LEVELS[STRESS_LEVELS.length - 1];
    for (let k = 0; k < max; k++) {
      const kind = Math.floor(r() * GEOS.length);
      this.props.push({
        x: minX + r() * (maxX - minX),
        y: BASE_Y[kind],
        z: minZ + r() * (maxZ - minZ),
        phase: r() * Math.PI * 2,
        spin: (r() - 0.5) * 3,
        kind,
      });
    }
    GEOS.forEach((geo, k) => {
      const im = new THREE.InstancedMesh(geo, MATS[k], max);
      im.count = 0;
      im.frustumCulled = false;
      im.castShadow = true;
      im.receiveShadow = true;
      this.inst.push(im);
      this.group.add(im);
    });
  }

  get count(): number {
    return STRESS_LEVELS[this.levelIndex];
  }

  cycle(): void {
    this.setLevel((this.levelIndex + 1) % STRESS_LEVELS.length);
  }

  setLevel(index: number): void {
    this.levelIndex = index;
    this.sync();
  }

  setInstanced(on: boolean): void {
    this.instanced = on;
    this.sync();
  }

  private sync(): void {
    const n = this.instanced ? 0 : this.count;
    while (this.meshes.length < n) {
      const p = this.props[this.meshes.length];
      const mesh = new THREE.Mesh(GEOS[p.kind], MATS[p.kind]);
      mesh.position.set(p.x, p.y, p.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.meshes.push(mesh);
    }
    const keep = this.meshes.slice(0, n);
    // Rebuild the child list in one go rather than calling remove() thousands of times.
    this.group.children = [...this.inst, ...keep];
    for (const m of this.meshes) m.parent = null;
    for (const m of keep) m.parent = this.group;

    this.counts.fill(0);
    if (this.instanced) for (let k = 0; k < this.count; k++) this.counts[this.props[k].kind]++;
    this.inst.forEach((im, k) => (im.count = this.counts[k]));
    this.update(performance.now() / 1000);
  }

  update(t: number): void {
    const n = this.count;
    if (n === 0) return;
    const { props } = this;
    if (!this.instanced) {
      for (let k = 0; k < n; k++) {
        const p = props[k];
        const mesh = this.meshes[k];
        mesh.position.y = p.y + Math.sin(t * 2 + p.phase) * 0.04;
        mesh.rotation.y = t * p.spin + p.phase;
      }
      return;
    }
    this.counts.fill(0);
    for (let k = 0; k < n; k++) {
      const p = props[k];
      this.e.set(0, t * p.spin + p.phase, 0);
      this.q.setFromEuler(this.e);
      this.pos.set(p.x, p.y + Math.sin(t * 2 + p.phase) * 0.04, p.z);
      this.m.compose(this.pos, this.q, this.one);
      this.inst[p.kind].setMatrixAt(this.counts[p.kind]++, this.m);
    }
    for (const im of this.inst) im.instanceMatrix.needsUpdate = true;
  }
}
