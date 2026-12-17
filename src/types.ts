import type * as THREE from 'three';

import type { Ingredient } from './ingredients';
export type { Ingredient };

export type TileKind =
  | 'floor'
  | 'counter'
  | 'crate'
  | 'board'
  | 'plates'
  | 'serve'
  | 'bin'
  | 'stove'
  | 'sink'
  | 'return'
  | 'planter'
  | 'seeds'
  | 'oven'
  /** logs for a wood-fired oven */
  | 'woodpile'
  | 'compost'
  /** bamboo mat: nori + rice + fillings, hold Chop to roll */
  | 'mat'
  /** conveyor belt: carries what is on it to the next tile */
  | 'belt';

export type ItemKind = 'ingredient' | 'plate' | 'pot' | 'seed' | 'can' | 'pizza' | 'fert' | 'sushi' | 'log';

export interface Item {
  id: number;
  kind: ItemKind;
  /** Ingredient (raw or chopped), or what a seed grows into. */
  ingredient: Ingredient | null;
  chopped: boolean;
  /** Chopping progress 0..1, kept if someone picks the item up halfway. */
  chop: number;
  /** Plate: salad parts (or bowl toppings). Pot: what is in the soup. Pizza: toppings. Sushi: fillings. Sorted by name on plates, pizzas and sushi. */
  contents: Ingredient[];
  /** Plate: the soup or bowl base poured on it. Sushi: 'rice' once the rice is in. */
  soup: Ingredient | null;
  /** Plate: dirty plates come back as a stack of `count`. */
  dirty: boolean;
  count: number;
  /** Pot and pizza: cooking/baking progress (0..1) and burning progress after that. */
  cook: number;
  burn: number;
  /** Watering can: 0..1 full. */
  water: number;
  mesh: THREE.Group;
  /** 1 → 0 "pop" animation when the item changes or moves. */
  pop: number;
  /** Fingerprint of what the mesh shows; the mesh is rebuilt when it changes. */
  look: string;
}

export interface Plant {
  ing: Ingredient;
  /** 0..1, ripe at 1. Only grows while the soil is wet. */
  growth: number;
  /** 0..1, dries out over time. */
  water: number;
  /** Fertilised from the compost: grows twice as fast, dries half as fast. */
  fert: boolean;
}

export interface ProgressBar {
  group: THREE.Group;
  fill: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

export interface Tile {
  index: number;
  i: number;
  j: number;
  x: number;
  z: number;
  kind: TileKind;
  solid: boolean;
  /** What a crate or seed box hands out. */
  ingredient: Ingredient | null;
  /** What sits on top: counter, board or stove. */
  item: Item | null;
  /** Progress bar (boards, stoves, sinks, planters). */
  bar: ProgressBar | null;
  /** Plates: clean plates left (-1 = endless). Return: dirty plates. Sink: dirty plates soaking. Compost: fertiliser bags ready. */
  count: number;
  /** Sink: clean plates on the rack. */
  clean: number;
  /** Sink: washing progress of the current plate. Compost: how full the bin is (0..1). Wood-fired oven: fire left (0..1). */
  progress: number;
  plant: Plant | null;
  /** Belt: the tile it carries items to (null at the end of the line). */
  next: Tile | null;
}

export interface Order {
  id: number;
  /** Key into RECIPES. */
  recipe: string;
  time: number;
  total: number;
}
