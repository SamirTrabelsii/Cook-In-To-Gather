import * as THREE from 'three';
import { ING_COLOR, isBowl, LIQUID_COLOR, potFill } from './ingredients';
import type { Ingredient, Item, ItemKind } from './types';

export { ING_COLOR };
const SOUP_COLOR = LIQUID_COLOR;
const BURNT = 0x2a211c;

const std = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });

// Geometries and materials are shared by every item, so 100 tomatoes cost one upload.
const geo = {
  tomato: new THREE.SphereGeometry(0.17, 18, 12),
  stem: new THREE.CylinderGeometry(0.015, 0.02, 0.07, 6),
  cabbage: new THREE.IcosahedronGeometry(0.2, 1),
  tomatoSlice: new THREE.CylinderGeometry(0.095, 0.095, 0.035, 14),
  cabbageLeaf: new THREE.BoxGeometry(0.17, 0.035, 0.12),
  onion: new THREE.SphereGeometry(0.15, 16, 12),
  onionTip: new THREE.ConeGeometry(0.05, 0.11, 8),
  carrot: new THREE.ConeGeometry(0.075, 0.36, 12),
  carrotLeaf: new THREE.ConeGeometry(0.03, 0.16, 5),
  carrotDisc: new THREE.CylinderGeometry(0.065, 0.065, 0.03, 12),
  plate: new THREE.CylinderGeometry(0.3, 0.24, 0.05, 28),
  stain: new THREE.CircleGeometry(0.08, 10),
  bowl: new THREE.CylinderGeometry(0.24, 0.15, 0.13, 24, 1, true),
  bowlBase: new THREE.CylinderGeometry(0.15, 0.15, 0.02, 20),
  soup: new THREE.CircleGeometry(0.225, 24),
  potWall: new THREE.CylinderGeometry(0.27, 0.24, 0.28, 24, 1, true),
  potBase: new THREE.CylinderGeometry(0.24, 0.24, 0.03, 24),
  potRim: new THREE.TorusGeometry(0.27, 0.025, 8, 28),
  handle: new THREE.BoxGeometry(0.1, 0.04, 0.06),
  liquid: new THREE.CircleGeometry(0.255, 24),
  packet: new THREE.BoxGeometry(0.2, 0.26, 0.035),
  band: new THREE.BoxGeometry(0.205, 0.07, 0.04),
  canBody: new THREE.CylinderGeometry(0.13, 0.15, 0.24, 18),
  spout: new THREE.CylinderGeometry(0.018, 0.03, 0.28, 8),
  canHandle: new THREE.TorusGeometry(0.08, 0.02, 6, 14, Math.PI),
  dough: new THREE.SphereGeometry(0.17, 16, 10),
  cheeseBall: new THREE.SphereGeometry(0.14, 16, 12),
  cheeseSlice: new THREE.CylinderGeometry(0.075, 0.075, 0.03, 12),
  basilLeaf: new THREE.SphereGeometry(0.08, 10, 6),
  basilStem: new THREE.CylinderGeometry(0.012, 0.014, 0.2, 5),
  pizzaBase: new THREE.CylinderGeometry(0.29, 0.29, 0.04, 28),
  log: new THREE.CylinderGeometry(0.085, 0.085, 0.46, 8),
  pizzaRim: new THREE.TorusGeometry(0.27, 0.035, 8, 28),
  sauce: new THREE.CircleGeometry(0.24, 24),
  cheeseBlob: new THREE.SphereGeometry(0.06, 10, 6),
  sack: new THREE.SphereGeometry(0.16, 12, 10),
  sackTie: new THREE.CylinderGeometry(0.05, 0.07, 0.08, 8),
  sheet: new THREE.BoxGeometry(0.34, 0.012, 0.34),
  cuke: new THREE.CapsuleGeometry(0.055, 0.26, 4, 10),
  egg: new THREE.SphereGeometry(0.1, 14, 10),
  slab: new THREE.BoxGeometry(0.13, 0.035, 0.08),
  smallDisc: new THREE.CylinderGeometry(0.05, 0.05, 0.025, 12),
  yolk: new THREE.CylinderGeometry(0.028, 0.028, 0.03, 10),
  grain: new THREE.SphereGeometry(0.035, 8, 6),
  noodle: new THREE.TorusGeometry(0.06, 0.008, 4, 14),
  makiBody: new THREE.CylinderGeometry(0.07, 0.07, 0.09, 14),
  makiTop: new THREE.CircleGeometry(0.058, 14),
  makiCore: new THREE.CircleGeometry(0.03, 10),
  geta: new THREE.BoxGeometry(0.5, 0.035, 0.2),
  riceDome: new THREE.SphereGeometry(0.17, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
  riceLayer: new THREE.BoxGeometry(0.3, 0.03, 0.3),
  // Toybox restyle (design/7-ingredients.webp)
  leafBit: new THREE.SphereGeometry(0.05, 8, 4),
  // Outer leaves cup the lower half, leaving the pale head showing on top.
  cabbageShell: new THREE.SphereGeometry(0.2, 12, 6, 0, 1.9, 0.85, 1.25),
  cube: new THREE.BoxGeometry(0.05, 0.05, 0.05),
  stick: new THREE.BoxGeometry(0.12, 0.03, 0.03),
  cheeseWedge: new THREE.CylinderGeometry(0.1, 0.1, 0.05, 14, 1, false, 0, 1.6),
  penne: new THREE.CylinderGeometry(0.032, 0.032, 0.11, 8),
  fillet: new THREE.BoxGeometry(0.3, 0.08, 0.17),
  filletStripe: new THREE.BoxGeometry(0.014, 0.084, 0.17),
  plateRim: new THREE.TorusGeometry(0.275, 0.02, 6, 28),
  spoonHandle: new THREE.CylinderGeometry(0.014, 0.018, 0.26, 6),
  spoonHead: new THREE.SphereGeometry(0.045, 10, 6),
  ramenNori: new THREE.BoxGeometry(0.15, 0.17, 0.01),
  sauceBlob: new THREE.SphereGeometry(0.09, 12, 8),
};

const mat = {
  tomato: std(0xe8483a, { roughness: 0.4 }),
  tomatoInside: std(0xf2785a),
  stem: std(0x3f7d2c, { roughness: 0.8 }),
  cabbage: std(0x7ccf6a, { roughness: 0.75, flatShading: true }),
  onion: std(0xd08a3c, { roughness: 0.45 }),
  onionInside: std(0xf6ead8),
  carrot: std(0xf28c28, { roughness: 0.5 }),
  leaf: std(0x4caf50),
  plate: std(0xfbf3e3, { roughness: 0.3, side: THREE.DoubleSide }),
  plateRim: std(0xe0a55a, { roughness: 0.5 }),
  woodBowl: std(0x9a6440, { roughness: 0.65, side: THREE.DoubleSide }),
  dirty: std(0xc9bc9c, { roughness: 0.85 }),
  stain: std(0x8a6a3c, { roughness: 1 }),
  pot: std(0xc06a3a, { metalness: 0.55, roughness: 0.35, side: THREE.DoubleSide }),
  dark: std(0x5d4037),
  packet: std(0xf3e3c3),
  band: std(0xf28c28),
  can: std(0xc9a25a, { roughness: 0.4, metalness: 0.35 }),
  dough: std(0xf1dfb5, { roughness: 0.8 }),
  cheese: std(0xf7f3e6, { roughness: 0.5 }),
  basil: std(0x3fa34d, { roughness: 0.6 }),
  pasta: std(0xf2c14e, { roughness: 0.6 }),
  cabbageDark: std(0x4f9e3f, { roughness: 0.75, side: THREE.DoubleSide }),
  crustRaw: std(0xf1dfb5, { roughness: 0.85 }),
  crustBaked: std(0xdc9a52, { roughness: 0.75 }),
  burnt: std(0x2a211c, { roughness: 1 }),
  sauce: std(0xc9341f, { roughness: 0.5 }),
  meltCheese: std(0xfbeec0, { roughness: 0.45 }),
  sack: std(0x7a5a38, { roughness: 0.95 }),
  sackTie: std(0x4caf50),
  fish: std(0xf3875f, { roughness: 0.45 }),
  fishStripe: std(0xfbe3d6, { roughness: 0.5 }),
  cuke: std(0x3f8f35, { roughness: 0.5 }),
  cukeInside: std(0xd3ecae, { roughness: 0.6 }),
  egg: std(0xf1dcbf, { roughness: 0.35 }),
  eggWhite: std(0xfffaf0, { roughness: 0.35 }),
  yolk: std(0xffc23a, { roughness: 0.5 }),
  nori: std(0x1e3326, { roughness: 0.8 }),
  rice: std(0xfbf8f0, { roughness: 0.85 }),
  riceSack: std(0xc9a173, { roughness: 0.95 }),
  noodle: std(0xf2d488, { roughness: 0.6 }),
  wood: std(0xa8703f, { roughness: 0.8 }),
};

const liquidMats = new Map<number, THREE.MeshStandardMaterial>();
function liquidMat(color: number): THREE.MeshStandardMaterial {
  let m = liquidMats.get(color);
  if (!m) {
    m = std(color, { roughness: 0.25 });
    liquidMats.set(color, m);
  }
  return m;
}

const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  return o;
};

const SPOTS: [number, number][] = [
  [-0.07, 0.03],
  [0.07, 0.04],
  [0, -0.07],
];

/** How each ingredient looks whole, as it comes from a crate or a planter. Base at y = 0. */
const RAW_LOOK: Record<Ingredient, (g: THREE.Group) => void> = {
  tomato(g) {
    const body = mesh(geo.tomato, mat.tomato, 0, 0.145, 0);
    body.scale.y = 0.85;
    g.add(body, mesh(geo.stem, mat.stem, 0, 0.31, 0));
    // Leafy green star on top, as on the sheet.
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const leaf = mesh(geo.leafBit, mat.stem, Math.cos(a) * 0.045, 0.285, Math.sin(a) * 0.045);
      leaf.scale.set(1, 0.25, 0.45);
      leaf.rotation.y = -a;
      g.add(leaf);
    }
  },
  cabbage(g) {
    const head = mesh(geo.cabbage, mat.cabbage, 0, 0.18, 0);
    head.scale.setScalar(0.85);
    g.add(head);
    // Darker outer leaves cupped around the head.
    for (let k = 0; k < 3; k++) {
      const shell = mesh(geo.cabbageShell, mat.cabbageDark, 0, 0.17, 0);
      shell.rotation.y = (k / 3) * Math.PI * 2;
      g.add(shell);
    }
  },
  onion(g) {
    const bulb = mesh(geo.onion, mat.onion, 0, 0.14, 0);
    bulb.scale.y = 0.9;
    g.add(bulb, mesh(geo.onionTip, mat.onion, 0, 0.29, 0));
  },
  carrot(g) {
    const root = mesh(geo.carrot, mat.carrot, 0.04, 0.085, 0);
    root.scale.set(1.2, 1, 1.2);
    root.rotation.z = -Math.PI / 2;
    g.add(root);
    for (const a of [-0.5, 0, 0.5]) {
      const leaf = mesh(geo.carrotLeaf, mat.leaf, -0.2, 0.1, a * 0.1);
      leaf.rotation.z = Math.PI / 2 + 0.4;
      leaf.rotation.x = a;
      g.add(leaf);
    }
  },
  dough(g) {
    const ball = mesh(geo.dough, mat.dough, 0, 0.11, 0);
    ball.scale.set(1.1, 0.65, 1.1);
    g.add(ball);
  },
  cheese(g) {
    const ball = mesh(geo.cheeseBall, mat.cheese, -0.03, 0.12, 0);
    ball.scale.set(1, 0.85, 1);
    g.add(ball, mesh(geo.cheeseWedge, mat.cheese, 0.08, 0.025, 0.06));
  },
  basil(g) {
    g.add(mesh(geo.basilStem, mat.stem, 0, 0.1, 0));
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const leaf = mesh(geo.basilLeaf, mat.basil, Math.cos(a) * 0.08, 0.14 + (k % 2) * 0.06, Math.sin(a) * 0.08);
      leaf.scale.set(1, 0.35, 0.7);
      leaf.rotation.y = -a;
      g.add(leaf);
    }
  },
  rice(g) {
    const sack = mesh(geo.sack, mat.riceSack, 0, 0.13, 0);
    sack.scale.set(1, 0.85, 0.8);
    // Open sack with white rice showing at the top.
    const top = mesh(geo.riceDome, mat.rice, 0, 0.22, 0);
    top.scale.set(0.45, 0.35, 0.45);
    g.add(sack, mesh(geo.sackTie, mat.riceSack, 0, 0.24, 0), top);
  },
  noodles(g) {
    // A nest of fresh noodles.
    for (let k = 0; k < 7; k++) {
      const n = mesh(geo.noodle, mat.noodle, Math.cos(k * 2.4) * 0.05, 0.02 + (k % 3) * 0.025, Math.sin(k * 2.4) * 0.05);
      n.rotation.set(Math.PI / 2 + (k % 2) * 0.3, 0, k);
      n.scale.setScalar(1.5);
      g.add(n);
    }
  },
  fish(g) {
    // A salmon fillet with pale stripes.
    const f = mesh(geo.fillet, mat.fish, 0, 0.04, 0);
    f.rotation.y = 0.3;
    for (const x of [-0.08, 0, 0.08]) {
      const st = mesh(geo.filletStripe, mat.fishStripe, x, 0.001, 0);
      st.rotation.y = 0.35;
      st.scale.y = 1.02;
      f.add(st);
    }
    g.add(f);
  },
  cucumber(g) {
    const c = mesh(geo.cuke, mat.cuke, 0, 0.07, 0);
    c.rotation.z = Math.PI / 2;
    g.add(c);
  },
  egg(g) {
    const e = mesh(geo.egg, mat.egg, 0, 0.11, 0);
    e.scale.set(0.85, 1.15, 0.85);
    g.add(e);
  },
  nori(g) {
    for (let k = 0; k < 3; k++) {
      const s = mesh(geo.sheet, mat.nori, 0, 0.01 + k * 0.014, 0);
      s.rotation.y = k * 0.15;
      g.add(s);
    }
  },
  pasta(g) {
    // A little pile of penne.
    for (let k = 0; k < 7; k++) {
      const a = k * 2.4;
      const r = k === 6 ? 0 : 0.07;
      const pc = mesh(geo.penne, mat.pasta, Math.cos(a) * r, 0.035 + (k === 6 ? 0.05 : 0), Math.sin(a) * r);
      pc.rotation.set(Math.PI / 2, 0, a);
      g.add(pc);
    }
  },
};

/** One chopped piece (k = 0..2) of each ingredient, for boards, plates and toppings. */
const CHOPPED_LOOK: Record<Ingredient, (k: number) => THREE.Mesh> = {
  tomato: () => mesh(geo.tomatoSlice, mat.tomatoInside),
  cabbage: () => mesh(geo.cabbageLeaf, mat.cabbage),
  onion(k) {
    // Diced: little cream cubes.
    const c = mesh(geo.cube, mat.onionInside);
    c.rotation.y = k;
    c.add(mesh(geo.cube, mat.onionInside, 0.055, 0, 0.01), mesh(geo.cube, k === 1 ? mat.onion : mat.onionInside, 0.02, 0.03, 0.04));
    return c;
  },
  carrot: () => mesh(geo.carrotDisc, mat.carrot),
  dough: () => mesh(geo.cheeseSlice, mat.dough),
  cheese(k) {
    // Shredded mozzarella sticks.
    const st = mesh(geo.stick, mat.cheese);
    st.rotation.y = k * 0.8;
    st.add(mesh(geo.stick, mat.cheese, 0, 0.03, 0.04));
    return st;
  },
  basil() {
    const leaf = mesh(geo.basilLeaf, mat.basil);
    leaf.scale.set(1, 0.3, 0.6);
    return leaf;
  },
  pasta() {
    const pc = mesh(geo.penne, mat.pasta);
    pc.rotation.z = Math.PI / 2;
    return pc;
  },
  rice: () => mesh(geo.grain, mat.rice),
  noodles() {
    const n = mesh(geo.noodle, mat.noodle);
    n.rotation.x = Math.PI / 2;
    return n;
  },
  fish() {
    const s = mesh(geo.slab, mat.fish);
    const st = mesh(geo.filletStripe, mat.fishStripe, 0.02, 0, 0);
    st.scale.set(0.8, 0.45, 0.47);
    s.add(st);
    return s;
  },
  cucumber(k) {
    const d = mesh(geo.smallDisc, mat.cuke);
    if (k !== 1) d.add(mesh(geo.yolk, mat.cukeInside, 0, 0.002, 0));
    return d;
  },
  egg() {
    const d = mesh(geo.smallDisc, mat.eggWhite);
    d.add(mesh(geo.yolk, mat.yolk, 0, 0.004, 0));
    return d;
  },
  nori: () => mesh(geo.slab, mat.nori),
};

/** Toppings the pizza look draws in its own way; others show as chopped pieces. */
const PIZZA_DRAWN = new Set<Ingredient>(['tomato', 'cheese', 'basil']);

/** A raw or chopped ingredient whose base sits at y = 0. */
export function ingredientMesh(ing: Ingredient, chopped: boolean, scale = 1): THREE.Group {
  const g = new THREE.Group();
  if (!chopped) RAW_LOOK[ing](g);
  else {
    SPOTS.forEach(([x, z], k) => {
      const piece = CHOPPED_LOOK[ing](k);
      piece.position.set(x, 0.02 + k * 0.014, z);
      piece.rotation.y += k * 1.3;
      g.add(piece);
    });
  }
  g.scale.setScalar(scale);
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = true;
  });
  return g;
}

let nextId = 1;

/** `id` is given when a guest recreates an item the host made. */
export function createItem(kind: ItemKind, ingredient: Ingredient | null = null, id?: number): Item {
  if (id !== undefined) nextId = Math.max(nextId, id + 1);
  const item: Item = {
    id: id ?? nextId++,
    kind,
    ingredient,
    chopped: false,
    chop: 0,
    contents: [],
    soup: null,
    dirty: false,
    count: 1,
    cook: 0,
    burn: 0,
    water: kind === 'can' ? 1 : 0,
    mesh: new THREE.Group(),
    pop: 0,
    look: '',
  };
  refreshItemMesh(item);
  return item;
}

/** Soup takes 3 chopped veg; one pack of pasta fills a pot. */
export const potCapacity = (p: Item): number => (p.contents[0] ? potFill(p.contents[0]) : 3);
export const potFull = (p: Item): boolean => p.kind === 'pot' && p.contents.length > 0 && p.contents.length === potCapacity(p);
export const potDone = (p: Item): boolean => potFull(p) && p.cook >= 1 && p.burn < 1;
export const potBurnt = (p: Item): boolean => p.kind === 'pot' && p.burn >= 1;
export const pizzaBaked = (p: Item): boolean => p.kind === 'pizza' && p.cook >= 1 && p.burn < 1;
export const pizzaBurnt = (p: Item): boolean => p.kind === 'pizza' && p.burn >= 1;

function lookOf(it: Item): string {
  switch (it.kind) {
    case 'ingredient':
    case 'seed':
      return `${it.kind}|${it.ingredient}|${it.chopped}`;
    case 'plate':
      return `plate|${it.dirty ? 'd' + Math.min(it.count, 5) : ''}|${it.contents.join()}|${it.soup}`;
    case 'pot':
      return `pot|${it.contents.join()}|${potBurnt(it) ? 'b' : potDone(it) ? 'd' : 'r'}`;
    case 'can':
    case 'fert':
    case 'log':
      return it.kind;
    case 'pizza':
      return `pizza|${it.contents.join()}|${pizzaBurnt(it) ? 'b' : it.cook >= 1 ? 'd' : 'r'}`;
    case 'sushi':
      return `sushi|${it.contents.join()}|${it.soup ?? ''}|${it.chopped}`;
  }
}

/** Rebuild the item's mesh if what it shows has changed. Cheap to call often. */
export function refreshItemMesh(it: Item): boolean {
  const look = lookOf(it);
  if (look === it.look) return false;
  it.look = look;
  const g = it.mesh;
  g.clear();
  g.userData.liquid = undefined;
  switch (it.kind) {
    case 'log':
      for (const [x, y] of [[-0.09, 0.08], [0.09, 0.08], [0, 0.22]]) {
        const l = mesh(geo.log, mat.wood, x, y, 0);
        l.rotation.x = Math.PI / 2;
        g.add(l);
      }
      break;
    case 'ingredient':
      if (it.ingredient) g.add(ingredientMesh(it.ingredient, it.chopped));
      break;
    case 'seed': {
      const p = mesh(geo.packet, mat.packet, 0, 0.14, 0);
      p.rotation.x = -0.25;
      const b = mesh(geo.band, mat.band, 0, 0.1, 0.012);
      b.rotation.x = -0.25;
      const sprout = ingredientMesh(it.ingredient ?? 'carrot', false, 0.45);
      sprout.position.set(0, 0.17, 0.03);
      sprout.rotation.x = -0.25;
      g.add(p, b, sprout);
      break;
    }
    case 'can': {
      const spout = mesh(geo.spout, mat.can, 0, 0.2, 0.18);
      spout.rotation.x = Math.PI / 4;
      const handle = mesh(geo.canHandle, mat.can, 0, 0.24, -0.02);
      handle.rotation.y = Math.PI / 2;
      g.add(mesh(geo.canBody, mat.can, 0, 0.12, 0), spout, handle);
      break;
    }
    case 'fert': {
      const sack = mesh(geo.sack, mat.sack, 0, 0.15, 0);
      sack.scale.set(1, 1.1, 0.85);
      g.add(sack, mesh(geo.sackTie, mat.sackTie, 0, 0.32, 0));
      break;
    }
    case 'pizza': {
      const burnt = pizzaBurnt(it);
      const baked = it.cook >= 1;
      const crust = burnt ? mat.burnt : baked ? mat.crustBaked : mat.crustRaw;
      const rim = mesh(geo.pizzaRim, crust, 0, 0.045, 0);
      rim.rotation.x = Math.PI / 2;
      g.add(mesh(geo.pizzaBase, crust, 0, 0.02, 0), rim);
      if (!burnt) {
        if (it.contents.includes('tomato')) {
          const sauce = mesh(geo.sauce, mat.sauce, 0, 0.042, 0);
          sauce.rotation.x = -Math.PI / 2;
          g.add(sauce);
          for (let k = 0; k < 4; k++) {
            const a = (k / 4) * Math.PI * 2 + 0.8;
            g.add(mesh(geo.tomatoSlice, mat.tomato, Math.cos(a) * 0.17, 0.05, Math.sin(a) * 0.17));
          }
        }
        if (it.contents.includes('cheese')) {
          for (let k = 0; k < 5; k++) {
            const a = (k / 5) * Math.PI * 2 + 0.3;
            const blob = mesh(geo.cheeseBlob, baked ? mat.meltCheese : mat.cheese, Math.cos(a) * 0.13, 0.05, Math.sin(a) * 0.13);
            blob.scale.set(1, baked ? 0.25 : 0.45, 1);
            g.add(blob);
          }
        }
        if (it.contents.includes('basil')) {
          for (let k = 0; k < 3; k++) {
            const a = (k / 3) * Math.PI * 2 + 1.2;
            const leaf = mesh(geo.basilLeaf, mat.basil, Math.cos(a) * 0.07, 0.065, Math.sin(a) * 0.07);
            leaf.scale.set(0.8, 0.25, 0.5);
            leaf.rotation.y = a;
            g.add(leaf);
          }
        }
        // Any other topping: its chopped pieces scattered on top.
        it.contents
          .filter((ing) => !PIZZA_DRAWN.has(ing))
          .forEach((ing, n) => {
            for (let k = 0; k < 3; k++) {
              const a = (k / 3) * Math.PI * 2 + n * 0.9;
              const piece = CHOPPED_LOOK[ing](k);
              piece.position.set(Math.cos(a) * 0.1, 0.06, Math.sin(a) * 0.1);
              piece.scale.multiplyScalar(0.7);
              g.add(piece);
            }
          });
      }
      break;
    }
    case 'sushi':
      if (!it.chopped) {
        // Unrolled: a nori sheet, rice spread on it, fillings in a line.
        g.add(mesh(geo.sheet, mat.nori, 0, 0.01, 0));
        if (it.soup) g.add(mesh(geo.riceLayer, mat.rice, 0, 0.03, 0));
        it.contents.forEach((ing, n) => {
          for (let k = 0; k < 3; k++) {
            const piece = CHOPPED_LOOK[ing](k);
            piece.position.set(-0.1 + k * 0.1, 0.06, (n - (it.contents.length - 1) / 2) * 0.08);
            piece.scale.multiplyScalar(0.6);
            g.add(piece);
          }
        });
      } else {
        // Rolled and cut: four maki pieces on a little wooden board.
        g.add(mesh(geo.geta, mat.wood, 0, 0.02, 0));
        const cores = it.contents.length ? it.contents : (['rice'] as Ingredient[]);
        for (let k = 0; k < 4; k++) {
          const x = -0.18 + k * 0.12;
          g.add(mesh(geo.makiBody, mat.nori, x, 0.085, 0));
          const top = mesh(geo.makiTop, mat.rice, x, 0.131, 0);
          top.rotation.x = -Math.PI / 2;
          const core = mesh(geo.makiCore, liquidMat(ING_COLOR[cores[k % cores.length]]), x, 0.133, 0);
          core.rotation.x = -Math.PI / 2;
          g.add(top, core);
        }
      }
      break;
    case 'plate':
      if (it.dirty) {
        for (let k = 0; k < Math.min(it.count, 5); k++) {
          g.add(mesh(geo.plate, mat.dirty, 0, 0.025 + k * 0.055, 0));
          const s = mesh(geo.stain, mat.stain, (k % 2) * 0.08 - 0.04, 0.052 + k * 0.055, 0.05);
          s.rotation.x = -Math.PI / 2;
          g.add(s);
        }
      } else if (it.soup) {
        // A bowl with no saucer: wooden for soups, ramen and rice, white china for pasta.
        const bowlMat = it.soup === 'pasta' ? mat.plate : mat.woodBowl;
        const bowl = new THREE.Group();
        bowl.position.y = -0.05;
        g.add(bowl);
        bowl.add(mesh(geo.bowlBase, bowlMat, 0, 0.06, 0), mesh(geo.bowl, bowlMat, 0, 0.12, 0));
        const soup = mesh(geo.soup, liquidMat(SOUP_COLOR[it.soup]), 0, 0.165, 0);
        soup.rotation.x = -Math.PI / 2;
        bowl.add(soup);
        if (isBowl(it.soup)) {
          // The bowl's base (a nest of pasta, noodles in broth, a mound of rice), toppings on top.
          if (it.soup === 'rice') bowl.add(mesh(geo.riceDome, mat.rice, 0, 0.15, 0));
          else if (it.soup === 'noodles') {
            // A sheet of nori standing at the back of the ramen.
            const sheet = mesh(geo.ramenNori, mat.nori, 0.06, 0.24, -0.15);
            sheet.rotation.set(-0.3, 0.3, 0);
            bowl.add(sheet);
            for (let k = 0; k < 5; k++) {
              const n = mesh(geo.noodle, mat.noodle, Math.cos(k * 2.4) * 0.07, 0.17, Math.sin(k * 2.4) * 0.07);
              n.rotation.set(Math.PI / 2, 0, 0);
              n.scale.setScalar(1.2);
              bowl.add(n);
            }
          } else {
            for (let k = 0; k < 8; k++) {
              const pc = mesh(geo.penne, mat.pasta, Math.cos(k * 2.4) * 0.11, 0.18, Math.sin(k * 2.4) * 0.11);
              pc.rotation.set(Math.PI / 2, 0, k * 0.9);
              bowl.add(pc);
            }
            const blob = mesh(geo.sauceBlob, mat.sauce, 0, 0.2, 0);
            blob.scale.set(1, 0.35, 1);
            bowl.add(blob);
          }
          it.contents.forEach((ing, k) => {
            const top = ingredientMesh(ing, true, 0.45);
            // On top of the rice mound, the sauce or the broth.
            top.position.set(k * 0.07 - 0.035, it.soup === 'rice' ? 0.29 : it.soup === 'pasta' ? 0.21 : 0.19, 0);
            bowl.add(top);
          });
        } else {
          const garnish = ingredientMesh(it.soup, true, 0.4);
          garnish.position.y = 0.16;
          bowl.add(garnish);
          // A wooden spoon resting in the soup.
          const spoon = new THREE.Group();
          spoon.add(mesh(geo.spoonHandle, mat.wood, 0, 0.13, 0), mesh(geo.spoonHead, mat.wood, 0, 0, 0));
          spoon.position.set(0.1, 0.18, 0.02);
          spoon.rotation.z = -0.9;
          bowl.add(spoon);
        }
      } else {
        const rim = mesh(geo.plateRim, mat.plateRim, 0, 0.048, 0);
        rim.rotation.x = Math.PI / 2;
        g.add(mesh(geo.plate, mat.plate, 0, 0.025, 0), rim);
        const n = it.contents.length;
        it.contents.forEach((ing, k) => {
          const m = ingredientMesh(ing, true, n > 2 ? 0.6 : 0.7);
          const a = (k / Math.max(1, n)) * Math.PI * 2 + 0.6;
          const r = n > 1 ? 0.11 : 0;
          m.position.set(Math.cos(a) * r, 0.05, Math.sin(a) * r);
          g.add(m);
        });
      }
      break;
    case 'pot': {
      const rim = mesh(geo.potRim, mat.pot, 0, 0.3, 0);
      rim.rotation.x = Math.PI / 2;
      g.add(mesh(geo.potBase, mat.pot, 0, 0.015, 0), mesh(geo.potWall, mat.pot, 0, 0.16, 0), rim);
      g.add(mesh(geo.handle, mat.dark, -0.32, 0.25, 0), mesh(geo.handle, mat.dark, 0.32, 0.25, 0));
      const n = it.contents.length;
      if (n > 0) {
        const ing = it.contents[0];
        const color = potBurnt(it)
          ? BURNT
          : potDone(it)
            ? SOUP_COLOR[ing]
            : new THREE.Color(SOUP_COLOR[ing]).lerp(new THREE.Color(0xffffff), 0.45).getHex();
        const y = 0.07 + (n / potCapacity(it)) * 0.195;
        const liquid = mesh(geo.liquid, liquidMat(color), 0, y, 0);
        liquid.rotation.x = -Math.PI / 2;
        liquid.userData.baseY = y;
        g.add(liquid);
        g.userData.liquid = liquid;
        if (!potDone(it) && !potBurnt(it)) {
          // Floating chopped pieces until they have cooked into soup.
          for (let k = 0; k < (isBowl(ing) ? 3 : n); k++) {
            const piece = ingredientMesh(ing, true, 0.55);
            piece.position.set(SPOTS[k][0] * 1.6, y - 0.012, SPOTS[k][1] * 1.6);
            g.add(piece);
          }
        }
      }
      break;
    }
  }
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = true;
  });
  return true;
}
