import { isBowl } from './ingredients';
import type { Ingredient, Item } from './types';

export interface Recipe {
  id: string;
  name: string;
  kind: 'salad' | 'soup' | 'pizza' | 'bowl' | 'sushi';
  /** Bowl: what is boiled and poured into the bowl (pasta, noodles, rice). */
  base?: Ingredient;
  /**
   * Salad: chopped parts on a plate, sorted by name. Soup: three of parts[0], cooked.
   * Pizza: toppings on a rolled base, baked. Bowl: the boiled base with these toppings.
   * Sushi: nori, rice and these fillings rolled on a mat.
   */
  parts: Ingredient[];
  points: number;
  /** Soups take longer, so their orders wait longer. */
  extraTime: number;
}

export const RECIPES: Record<string, Recipe> = {
  slices: { id: 'slices', name: 'Tomato slices', kind: 'salad', parts: ['tomato'], points: 20, extraTime: 0 },
  slaw: { id: 'slaw', name: 'Cabbage slaw', kind: 'salad', parts: ['cabbage'], points: 20, extraTime: 0 },
  salad: { id: 'salad', name: 'Salad', kind: 'salad', parts: ['cabbage', 'tomato'], points: 30, extraTime: 5 },
  sticks: { id: 'sticks', name: 'Carrot sticks', kind: 'salad', parts: ['carrot'], points: 25, extraTime: 10 },
  garden: { id: 'garden', name: 'Garden salad', kind: 'salad', parts: ['cabbage', 'carrot', 'tomato'], points: 45, extraTime: 20 },
  tomatoSoup: { id: 'tomatoSoup', name: 'Tomato soup', kind: 'soup', parts: ['tomato'], points: 40, extraTime: 25 },
  onionSoup: { id: 'onionSoup', name: 'Onion soup', kind: 'soup', parts: ['onion'], points: 40, extraTime: 25 },
  carrotSoup: { id: 'carrotSoup', name: 'Carrot soup', kind: 'soup', parts: ['carrot'], points: 50, extraTime: 35 },
  // Italy
  margherita: { id: 'margherita', name: 'Margherita', kind: 'pizza', parts: ['cheese', 'tomato'], points: 45, extraTime: 15 },
  rossa: { id: 'rossa', name: 'Pizza rossa', kind: 'pizza', parts: ['tomato'], points: 35, extraTime: 10 },
  bianca: { id: 'bianca', name: 'Pizza bianca', kind: 'pizza', parts: ['cheese'], points: 35, extraTime: 10 },
  marinara: { id: 'marinara', name: 'Marinara', kind: 'pizza', parts: ['basil', 'tomato'], points: 45, extraTime: 15 },
  basilPizza: { id: 'basilPizza', name: 'Pizza basilico', kind: 'pizza', parts: ['basil', 'cheese', 'tomato'], points: 60, extraTime: 25 },
  pomodoro: { id: 'pomodoro', name: 'Pasta pomodoro', kind: 'bowl', base: 'pasta', parts: ['tomato'], points: 40, extraTime: 25 },
  formaggio: { id: 'formaggio', name: 'Pasta al formaggio', kind: 'bowl', base: 'pasta', parts: ['cheese'], points: 40, extraTime: 25 },
  pesto: { id: 'pesto', name: 'Pasta al basilico', kind: 'bowl', base: 'pasta', parts: ['basil', 'cheese'], points: 55, extraTime: 30 },
  caprese: { id: 'caprese', name: 'Caprese salad', kind: 'salad', parts: ['basil', 'cheese', 'tomato'], points: 45, extraTime: 20 },
  sunomono: { id: 'sunomono', name: 'Cucumber salad', kind: 'salad', parts: ['cucumber'], points: 25, extraTime: 5 },
  kappa: { id: 'kappa', name: 'Cucumber roll', kind: 'sushi', parts: ['cucumber'], points: 40, extraTime: 20 },
  salmonRoll: { id: 'salmonRoll', name: 'Salmon roll', kind: 'sushi', parts: ['fish'], points: 45, extraTime: 20 },
  rainbowRoll: { id: 'rainbowRoll', name: 'Rainbow roll', kind: 'sushi', parts: ['cucumber', 'fish'], points: 60, extraTime: 30 },
  ramen: { id: 'ramen', name: 'Egg ramen', kind: 'bowl', base: 'noodles', parts: ['egg'], points: 45, extraTime: 25 },
  fishRamen: { id: 'fishRamen', name: 'Salmon ramen', kind: 'bowl', base: 'noodles', parts: ['egg', 'fish'], points: 60, extraTime: 30 },
  tamagoDon: { id: 'tamagoDon', name: 'Egg rice bowl', kind: 'bowl', base: 'rice', parts: ['egg'], points: 40, extraTime: 25 },
  salmonDon: { id: 'salmonDon', name: 'Salmon rice bowl', kind: 'bowl', base: 'rice', parts: ['cucumber', 'fish'], points: 55, extraTime: 30 },
};


export const recipeKey = (r: Recipe): string =>
  r.kind === 'soup' ? `soup:${r.parts[0]}` : r.kind === 'bowl' ? `bowl:${r.base}:${r.parts.join('+')}` : `${r.kind}:${r.parts.join('+')}`;
export const plateKey = (p: Item): string =>
  isBowl(p.soup) ? `bowl:${p.soup}:${p.contents.join('+')}` : p.soup ? `soup:${p.soup}` : `salad:${p.contents.join('+')}`;
export const pizzaKey = (p: Item): string => `pizza:${p.contents.join('+')}`;
export const sushiKey = (p: Item): string => `sushi:${p.contents.join('+')}`;

export type Chapter = 'home' | 'italy' | 'japan';
/** Chapters, with the place names and taglines from the chapter cards in design/. */
export const CHAPTERS: { id: Chapter; name: string; place: string; tag: string }[] = [
  { id: 'home', name: '🌱 Home kitchen', place: '', tag: 'The basics' },
  { id: 'italy', name: '🍕 Italy', place: "Nonna's Garden", tag: 'Pizza & pasta' },
  { id: 'japan', name: '🍣 Japan', place: 'Sakura Terrace', tag: 'Ramen & sushi' },
];

export interface Theme {
  floorA: number;
  floorB: number;
  wall: number;
}

export interface LevelDef {
  id: string;
  name: string;
  blurb: string;
  /**
   * One character per 1×1 m tile (14 × 9):
   * . floor · 1-4 floor where player 1-4 starts · # counter · C counter with the watering can
   * T tomato crate · G cabbage crate · O onion crate · E carrot seeds · K chopping board
   * H stove with a pot · W sink · R dirty-plate return · P plates · S serving counter · X bin · Y planter
   * D dough crate · M mozzarella crate · N pasta crate · B basil seeds · V pizza oven · = woodpile · Q compost bin
   */
  layout: string[];
  recipes: string[];
  time: number;
  /** Score needed for 1, 2 and 3 stars. */
  stars: [number, number, number];
  /** Served plates come back dirty and must be washed. */
  dirtyPlates: boolean;
  plates: number;
  orderEvery: number;
  orderTime: number;
  maxOrders: number;
  /** Shown for a few seconds when the round starts. */
  tip: string;
  chapter: Chapter;
  theme?: Theme;
  /** The dinner bell: every `every` s, `count` orders land at once; serve them all within `window` s for `bonus`. A cat naps in one of the `catDoors` [column, row] meanwhile. */
  /** Ovens burn wood: they only bake while fed with logs. */
  wood?: boolean;
  rush?: { every: number; count: number; window: number; bonus: number; catDoors: [number, number][] };
  /** Rain and heatwaves come and go during the round. */
  weather?: boolean;
  /** Guided training round: fixed orders, no clock, ends after `tutorialOrders` are served. */
  tutorialOrders?: string[];
}

export const LEVELS: LevelDef[] = [
  {
    id: 'training',
    name: 'Training',
    blurb: 'Learn the basics in about a minute. No clock, no pressure.',
    layout: [
      '##T#G##K#K##P#',
      '#1..........2#',
      '#............S',
      '#............S',
      '#...######...#',
      '#............#',
      '#............#',
      '#3..........4#',
      '######X#######',
    ],
    recipes: ['slices', 'salad'],
    time: 300,
    stars: [20, 45, 70],
    dirtyPlates: false,
    plates: 0,
    orderEvery: 999,
    orderTime: 300,
    maxOrders: 1,
    tip: '',
    tutorialOrders: ['slices', 'salad', 'slices'],
    chapter: 'home',
  },
  {
    id: 'first-shift',
    name: 'First Shift',
    blurb: 'Chop and plate fresh salads.',
    layout: [
      '#TT#GG#KK#P#S#',
      '#1..........2#',
      '#............#',
      'X...######...#',
      '#............#',
      '#............#',
      '#...######...#',
      '#3..........4#',
      '#K#K##P###S###',
    ],
    recipes: ['slices', 'slaw', 'salad'],
    time: 180,
    stars: [40, 100, 160],
    dirtyPlates: false,
    plates: 0,
    orderEvery: 16,
    orderTime: 75,
    maxOrders: 4,
    tip: 'Chop veg on a board, put it on a plate, and serve it at the green counter.',
    chapter: 'home',
  },
  {
    id: 'soup-kitchen',
    name: 'Soup Kitchen',
    blurb: 'A wall splits the kitchen: one side chops and washes, the other cooks and serves.',
    layout: [
      '#TTOO##HHH#S##',
      '#1....#.....2#',
      'K.....#......R',
      'K.....#......#',
      '#.....#......#',
      'W.....#......#',
      '#.....#......X',
      '#3....#.....4#',
      '#KK#X####P####',
    ],
    recipes: ['tomatoSoup', 'onionSoup'],
    time: 210,
    stars: [40, 110, 180],
    dirtyPlates: true,
    plates: 4,
    orderEvery: 20,
    orderTime: 85,
    maxOrders: 3,
    tip: 'Chop on the left, cook on the right. Pass food over the counters in the wall. Dirty plates go left to be washed.',
    chapter: 'home',
  },
  {
    id: 'greenhouse',
    name: 'Greenhouse',
    blurb: 'Plant and chop in the garden room. Run laps outside to water and cook.',
    layout: [
      '######HH#P####',
      '#2...........#',
      '#.###Y##Y###.#',
      '#.#1.......#.#',
      'W.#.ETKKGQ.#.S',
      '#.#.......3#.#',
      '#.###Y##Y###.#',
      '#...........4#',
      '######C###X###',
    ],
    recipes: ['sticks', 'garden', 'carrotSoup', 'salad'],
    time: 240,
    stars: [40, 110, 180],
    dirtyPlates: false,
    plates: 0,
    orderEvery: 24,
    orderTime: 100,
    maxOrders: 3,
    tip: 'Seeds are in the garden room, the watering can is outside: planters work from both sides. Compost makes fertiliser.',
    chapter: 'home',
    theme: { floorA: 0xcfdcb6, floorB: 0xb7c99a, wall: 0xa9d39b },
    weather: true,
  },
  {
    id: 'dinner-rush',
    name: 'Dinner Rush',
    blurb: 'One long table, a dinner bell and a sleepy cat.',
    layout: [
      '#TTGGOO#HHH###',
      '#1..........2#',
      '#............#',
      '#............#',
      '#.###K##K###.#',
      '#............#',
      '#............#',
      '#3..........4#',
      '##W#R##P#X#SS#',
    ],
    recipes: ['salad', 'slices', 'tomatoSoup', 'onionSoup'],
    time: 240,
    stars: [60, 150, 240],
    dirtyPlates: true,
    plates: 5,
    orderEvery: 20,
    orderTime: 80,
    maxOrders: 3,
    tip: 'Pass food over the long table. When the dinner bell rings, clear the 3 new orders fast, and mind the cat.',
    chapter: 'home',
    rush: { every: 60, count: 3, window: 45, bonus: 30, catDoors: [[12, 4], [1, 4]] },
  },
  {
    id: 'pizzeria',
    name: 'Pizzeria',
    blurb: 'An open floor and a wood-fired oven. Roll, top, bake, and keep the fire alive.',
    layout: [
      '#DD#TT#MM#VV##',
      '#1..........2#',
      'K............S',
      'K....####....S',
      '#....####....#',
      '#............#',
      '#3..........4#',
      '#............#',
      '#==#KK##X#####',
    ],
    recipes: ['margherita', 'rossa', 'bianca'],
    time: 210,
    stars: [50, 120, 200],
    dirtyPlates: false,
    plates: 0,
    orderEvery: 20,
    orderTime: 85,
    maxOrders: 4,
    tip: 'Roll dough on a board, add chopped toppings and bake. The oven only bakes while its fire burns: bring logs from the woodpile.',
    wood: true,
    chapter: 'italy',
    theme: { floorA: 0xeacba6, floorB: 0xcf9a72, wall: 0xf0cf8e },
  },
  {
    id: 'pasta-bar',
    name: 'Pasta Bar',
    blurb: 'One cook works inside the bar, one outside. The logs are inside, the oven is not.',
    layout: [
      '#DNN#TT#HHH#V#',
      '#1...........#',
      'K............#',
      'K............R',
      '#..###KK###..#',
      '#..#2.....#..#',
      '#..#......#..#',
      '#3.#.....4#..#',
      '#X##PWM=SS####',
    ],
    recipes: ['pomodoro', 'formaggio', 'margherita'],
    time: 240,
    stars: [60, 140, 220],
    dirtyPlates: true,
    plates: 4,
    orderEvery: 18,
    orderTime: 85,
    maxOrders: 4,
    tip: 'One pack of pasta fills a pot. Pour it onto a plate, then add a chopped topping.',
    wood: true,
    chapter: 'italy',
    theme: { floorA: 0xeacba6, floorB: 0xcf9a72, wall: 0xe9b97a },
  },
  {
    id: 'nonna',
    name: "Nonna's Garden",
    blurb: 'The garden is on one side of the stairs, the ovens on the other. So are the logs.',
    layout: [
      '#YY=#DD#VV##N#',
      '#1..#......2.K',
      'Y...###......H',
      'Y.....#......H',
      'W.....###....K',
      'C.......#....M',
      'Q.......###..X',
      '#3........#.4#',
      '#KK#B#TT#X#PS#',
    ],
    recipes: ['basilPizza', 'pesto', 'caprese', 'marinara'],
    time: 240,
    stars: [60, 150, 240],
    dirtyPlates: false,
    plates: 0,
    orderEvery: 18,
    orderTime: 95,
    maxOrders: 4,
    tip: 'Basil grows from seed. Fertiliser from the compost doubles its speed. Rain waters the garden; a heatwave dries it.',
    wood: true,
    chapter: 'italy',
    theme: { floorA: 0xe6ae82, floorB: 0xd4956a, wall: 0xb9d39b },
    weather: true,
  },
  {
    id: 'pizza-festival',
    name: 'Pizza Festival',
    blurb: 'The whole piazza is hungry. Four wood ovens in a cross, all asking for logs.',
    layout: [
      '#DD=K##K#MMTT#',
      '#1..........2#',
      '#.....V#.....#',
      'K.....##.....K',
      '#..V######V..#',
      '#.....##.....R',
      'W.....#V.....#',
      '#3..........4#',
      '#NN#HH#X#P#SS#',
    ],
    recipes: ['margherita', 'bianca', 'pomodoro', 'formaggio'],
    time: 240,
    stars: [60, 160, 260],
    dirtyPlates: true,
    plates: 5,
    orderEvery: 18,
    orderTime: 90,
    maxOrders: 4,
    tip: 'You do not need all four ovens. Feed the ones you use, and pass food across the cross.',
    wood: true,
    chapter: 'italy',
    theme: { floorA: 0xe8b98c, floorB: 0xc98d62, wall: 0xc8553d },
  },
  {
    id: 'ramen-stall',
    name: 'Ramen Stall',
    blurb: 'Noodles, rice and eggs in steaming bowls.',
    layout: [
      '#UU#JJ#FF#AA##',
      'K1..........2H',
      'K............H',
      '#...##..##...H',
      'W...##..##...#',
      'R............#',
      '#3..........4#',
      'P............S',
      '##KK#X###HH#S#',
    ],
    recipes: ['ramen', 'fishRamen', 'tamagoDon'],
    time: 210,
    stars: [50, 120, 200],
    dirtyPlates: true,
    plates: 4,
    orderEvery: 18,
    orderTime: 90,
    maxOrders: 4,
    tip: 'Boil one pack of noodles or rice per pot, pour it into a bowl, then add up to 2 chopped toppings.',
    chapter: 'japan',
    theme: { floorA: 0xd9ad78, floorB: 0xc99a64, wall: 0xe7d2b8 },
  },
  {
    id: 'sushi-train',
    name: 'Sushi Train',
    blurb: 'Two rooms, two conveyor belts. Roll sushi on bamboo mats.',
    layout: [
      '#AA#FF##ZZ#~~#',
      'I1....##...2.S',
      'I.....##.....S',
      'K....>>>>....~',
      'K.....##.....#',
      'H....<<<<....#',
      'H3....##...4.#',
      'P.....##.....#',
      '##X#####~~##X#',
    ],
    recipes: ['kappa', 'salmonRoll', 'rainbowRoll', 'sunomono'],
    time: 240,
    stars: [60, 140, 220],
    dirtyPlates: false,
    plates: 0,
    orderEvery: 20,
    orderTime: 100,
    maxOrders: 4,
    tip: 'The kitchen is split in two. Send rice, fish and cucumber across on the belt; lay nori on a mat, add rice and a filling, then hold Chop to roll.',
    chapter: 'japan',
    theme: { floorA: 0xd9ad78, floorB: 0xc99a64, wall: 0xc9ddd6 },
  },
  {
    id: 'blossom',
    name: 'Cherry Blossom Garden',
    blurb: 'Everything Japanese, cucumbers from the garden, and a belt down the middle.',
    layout: [
      '#YYYY#L#AA#FF#',
      'W1...........J',
      'C............J',
      'Q............Z',
      '#..>>>>>>>>..~',
      'U............~',
      'U3..........4#',
      '#............S',
      '#KKHH#P#X#HHS#',
    ],
    recipes: ['rainbowRoll', 'fishRamen', 'salmonDon', 'sunomono'],
    time: 240,
    stars: [60, 150, 240],
    dirtyPlates: false,
    plates: 0,
    orderEvery: 18,
    orderTime: 100,
    maxOrders: 4,
    tip: 'Cucumbers grow from seed here. The belt in the middle carries food to the mats and the serving side.',
    chapter: 'japan',
    theme: { floorA: 0xdcae7c, floorB: 0xcb9b68, wall: 0xf2c4ce },
    weather: true,
  },
];

export const starsFor = (def: LevelDef, score: number): number => def.stars.filter((s) => score >= s).length;
