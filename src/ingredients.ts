/**
 * Every ingredient in one table: names, icons, colours, how it is prepared,
 * what it goes into, and its letters in kitchen layouts.
 *
 * To add a food: add an entry here, then run `npm run typecheck`. TypeScript
 * points at the two places that still need its 3D look (RAW_LOOK and
 * CHOPPED_LOOK in items.ts). Recipes that use it go in levels.ts.
 */

/** What a prepared ingredient can go into. */
export type Use =
  /** chopped, on a plate as a salad */
  | 'salad'
  /** into a pot (soup, or boiled like pasta) */
  | 'pot'
  /** chopped, on a raw pizza base */
  | 'pizza'
  /** chopped, on a bowl of pasta */
  | 'pasta'
  /** chopped, on a bowl of ramen noodles */
  | 'ramen'
  /** chopped, on a rice bowl */
  | 'donburi'
  /** in a sushi roll: chopped fillings, or cooked rice poured from a pot */
  | 'sushi';

/** Bowl dishes, by the topping use their base takes. */
export const BOWL_NAME: Partial<Record<Use, string>> = { pasta: 'pasta', ramen: 'ramen', donburi: 'rice bowl' };

export interface IngredientDef {
  name: string;
  icon: string;
  /** One letter on the network. Must be unique. */
  code: string;
  /** Colour of the raw food (particles, chopped bits). */
  color: number;
  /** Colour as a soup in a pot or on a plate. */
  liquid: number;
  /**
   * chop: hold Chop on a board.
   * roll: hold Chop on a board to roll it into a pizza base.
   * boil: goes straight into a pot, no board.
   * sheet: laid on a sushi mat as the start of a roll (nori).
   */
  prep: 'chop' | 'roll' | 'boil' | 'sheet';
  uses: readonly Use[];
  /** How many fill a pot. Default 3. */
  potFill?: number;
  /** Poured from the pot it makes a bowl; toppings with this use go on it. */
  bowl?: Use;
  /** Layout letter of its crate. */
  crate?: string;
  /** Layout letter of its seed box: it is grown, not taken from a crate. */
  seeds?: string;
  /** What the ripe plant looks like in a planter. */
  ripe?: 'root' | 'bush';
}

export const INGREDIENTS = {
  tomato: {
    name: 'Tomato',
    icon: '🍅',
    code: 't',
    color: 0xe8483a,
    liquid: 0xd8432f,
    prep: 'chop',
    uses: ['salad', 'pot', 'pizza', 'pasta'],
    crate: 'T',
  },
  cabbage: { name: 'Cabbage', icon: '🥬', code: 'c', color: 0x7ccf6a, liquid: 0x8bc34a, prep: 'chop', uses: ['salad'], crate: 'G' },
  onion: { name: 'Onion', icon: '🧅', code: 'o', color: 0xd08a3c, liquid: 0xd9b36a, prep: 'chop', uses: ['pot'], crate: 'O' },
  carrot: {
    name: 'Carrot',
    icon: '🥕',
    code: 'r',
    color: 0xf28c28,
    liquid: 0xf29a3a,
    prep: 'chop',
    uses: ['salad', 'pot'],
    seeds: 'E',
    ripe: 'root',
  },
  dough: { name: 'Dough', icon: '🫓', code: 'd', color: 0xf1dfb5, liquid: 0xf1dfb5, prep: 'roll', uses: [], crate: 'D' },
  cheese: {
    name: 'Mozzarella',
    icon: '🧀',
    code: 'm',
    color: 0xf7f3e6,
    liquid: 0xf7f0d0,
    prep: 'chop',
    uses: ['salad', 'pizza', 'pasta'],
    crate: 'M',
  },
  basil: {
    name: 'Basil',
    icon: '🌿',
    code: 'b',
    color: 0x2f9a45,
    liquid: 0x3d8b3d,
    prep: 'chop',
    uses: ['salad', 'pizza', 'pasta'],
    seeds: 'B',
    ripe: 'bush',
  },
  pasta: {
    name: 'Pasta',
    icon: '🍝',
    code: 'p',
    color: 0xf2c14e,
    liquid: 0xf3d98b,
    prep: 'boil',
    uses: ['pot'],
    potFill: 1,
    bowl: 'pasta',
    crate: 'N',
  },
  rice: {
    name: 'Rice',
    icon: '🍚',
    code: 'i',
    color: 0xf6f3ea,
    liquid: 0xf7f4ec,
    prep: 'boil',
    uses: ['pot', 'sushi'],
    potFill: 1,
    bowl: 'donburi',
    crate: 'A',
  },
  noodles: {
    name: 'Noodles',
    icon: '🍜',
    code: 'n',
    color: 0xf0d48a,
    liquid: 0xc98a4a,
    prep: 'boil',
    uses: ['pot'],
    potFill: 1,
    bowl: 'ramen',
    crate: 'U',
  },
  fish: { name: 'Salmon', icon: '🐟', code: 'f', color: 0xf3875f, liquid: 0xf3a07f, prep: 'chop', uses: ['sushi', 'ramen', 'donburi'], crate: 'F' },
  cucumber: {
    name: 'Cucumber',
    icon: '🥒',
    code: 'k',
    color: 0x4f9e3f,
    liquid: 0x9ccf7a,
    prep: 'chop',
    uses: ['salad', 'sushi', 'donburi'],
    crate: 'I',
    seeds: 'L',
    ripe: 'bush',
  },
  egg: { name: 'Egg', icon: '🥚', code: 'e', color: 0xf1dcbf, liquid: 0xffe9a8, prep: 'chop', uses: ['ramen', 'donburi'], crate: 'J' },
  nori: { name: 'Nori', icon: '🟩', code: 'z', color: 0x1f3a2a, liquid: 0x1f3a2a, prep: 'sheet', uses: [], crate: 'Z' },
} as const satisfies Record<string, IngredientDef>;

export type Ingredient = keyof typeof INGREDIENTS;

export const ING: Record<Ingredient, IngredientDef> = INGREDIENTS;
export const INGREDIENT_LIST = Object.keys(INGREDIENTS) as Ingredient[];

function each<T>(f: (d: IngredientDef) => T): Record<Ingredient, T> {
  return Object.fromEntries(INGREDIENT_LIST.map((i) => [i, f(ING[i])])) as Record<Ingredient, T>;
}
export const ICON = each((d) => d.icon);
export const ING_NAME = each((d) => d.name);
export const ING_COLOR = each((d) => d.color);
export const LIQUID_COLOR = each((d) => d.liquid);

export const canUse = (i: Ingredient, use: Use): boolean => ING[i].uses.includes(use);
/** Goes on a chopping board (chopped or rolled). */
export const onBoard = (i: Ingredient): boolean => ING[i].prep === 'chop' || ING[i].prep === 'roll';
/** Laid on a sushi mat to start a roll. */
export const isSheet = (i: Ingredient | null): boolean => !!i && ING[i].prep === 'sheet';
export const rolls = (i: Ingredient | null): boolean => !!i && ING[i].prep === 'roll';
/** Goes into a pot as it comes from the crate. */
export const boils = (i: Ingredient | null): boolean => !!i && ING[i].prep === 'boil';
export const isBowl = (i: Ingredient | null): boolean => !!i && !!ING[i].bowl;
/** What a bowl of this base is called ("pasta", "ramen", "rice bowl"). */
export const bowlName = (i: Ingredient): string => BOWL_NAME[ING[i].bowl!] ?? ING[i].name.toLowerCase();
export const potFill = (i: Ingredient): number => ING[i].potFill ?? 3;
