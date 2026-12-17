import { describe, expect, test } from 'vitest';
import type { Tile, TileKind } from '../src/types';
import { Kitchen, newGame } from './harness';

/** Stations a cook can use from the floor they can walk to, starting at one spawn. */
function room(k: Kitchen, seat: number): Set<Tile> {
  const L = k.level;
  const [x, z] = L.spawns[seat];
  const start = L.floors.find((t) => t.x === x && t.z === z)!;
  const seen = new Set<Tile>([start]);
  const used = new Set<Tile>();
  for (const t of seen) {
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const u = L.tile(t.i + di, t.j + dj);
      if (!u) continue;
      if (u.solid) used.add(u);
      else seen.add(u);
    }
  }
  return used;
}
const kinds = (s: Set<Tile>): Set<TileKind> => new Set([...s].map((t) => t.kind));
const hasCan = (k: Kitchen, s: Set<Tile>): boolean => k.level.canTiles.some((t) => s.has(t));

describe('Soup Kitchen is split by a wall', () => {
  const k = new Kitchen('soup-kitchen');
  const left = kinds(room(k, 0));
  const right = kinds(room(k, 1));

  test('one side chops and washes, the other cooks and serves', () => {
    for (const kind of ['crate', 'board', 'sink'] as const) {
      expect(left.has(kind), kind).toBe(true);
      expect(right.has(kind), kind).toBe(false);
    }
    for (const kind of ['stove', 'plates', 'serve', 'return'] as const) {
      expect(right.has(kind), kind).toBe(true);
      expect(left.has(kind), kind).toBe(false);
    }
  });

  test('the wall counters are reachable from both sides', () => {
    const other = room(k, 1);
    expect([...room(k, 0)].filter((t) => other.has(t) && t.kind === 'counter').length).toBeGreaterThanOrEqual(5);
  });
});

describe('Greenhouse: a garden room inside a track', () => {
  const k = new Kitchen('greenhouse');
  const inside = room(k, 0);
  const outside = room(k, 1);

  test('seeds are inside, the can and sink outside', () => {
    expect(kinds(inside).has('seeds')).toBe(true);
    expect(kinds(outside).has('seeds')).toBe(false);
    expect(hasCan(k, outside)).toBe(true);
    expect(hasCan(k, inside)).toBe(false);
    expect(kinds(outside).has('sink')).toBe(true);
    expect(kinds(inside).has('sink')).toBe(false);
  });

  test('every planter can be used from both sides', () => {
    for (const p of k.tiles('planter')) expect(inside.has(p) && outside.has(p)).toBe(true);
  });
});

describe('Dinner Rush: the bell and the cat', () => {
  /** A rush has just started. Cooks start in the corners, away from the doorways. */
  const rushing = (): Kitchen => {
    const k = new Kitchen('dinner-rush');
    k.wait(60.1);
    return k;
  };
  const plate = (k: Kitchen, recipe: string): number => {
    const veg = recipe === 'slices' ? (['tomato'] as const) : (['cabbage', 'tomato'] as const);
    const it = (k.game as unknown as { spawn(kind: 'plate', ing: null): NonNullable<typeof k.me.held> }).spawn('plate', null);
    it.soup = recipe === 'tomatoSoup' ? 'tomato' : recipe === 'onionSoup' ? 'onion' : null;
    if (!it.soup) it.contents = [...veg];
    k.me.held = it;
    const before = k.game.score;
    k.grab(k.tile('serve'));
    return k.game.score - before;
  };

  test('the bell brings 3 orders and a cat that blocks a doorway', () => {
    const k = new Kitchen('dinner-rush');
    k.wait(59);
    expect(k.game.rushLeft).toBe(0);
    const before = k.game.orders.length;
    k.wait(1.1);
    expect(k.game.rushOrders.size).toBe(3);
    expect(k.game.orders.length).toBe(before + 3);
    const cat = k.level.catTile!;
    expect([cat.i, cat.j]).toEqual([12, 4]);
    expect(cat.solid).toBe(true);
  });

  test('clearing the rush pays the bonus and sends the cat away', () => {
    const k = rushing();
    const cat = k.level.catTile!;
    const recipes = k.game.orders.filter((o) => k.game.rushOrders.has(o.id)).map((o) => o.recipe);
    let last = 0;
    for (const r of recipes) last = plate(k, r);
    expect(k.toast).toBe('Rush cleared! +30');
    expect(last).toBeGreaterThanOrEqual(50);
    expect(k.game.rushLeft).toBe(0);
    expect(k.level.catTile).toBeNull();
    expect(cat.solid).toBe(false);
  });

  test('the cat leaves after 45 s, and uses the other doorway next time', () => {
    const k = rushing();
    k.wait(45.1);
    expect(k.game.rushLeft).toBe(0);
    expect(k.level.catTile).toBeNull();
    k.wait(15);
    expect([k.level.catTile!.i, k.level.catTile!.j]).toEqual([1, 4]);
  });

  test('the cat waits while a cook stands in the doorway', () => {
    const k = new Kitchen('dinner-rush');
    const door = k.level.tile(12, 4)!;
    k.me.place(door.x, door.z);
    k.wait(61);
    expect(k.level.catTile).toBeNull();
    const [x, z] = k.level.spawns[0];
    k.me.place(x, z);
    k.wait(0.1);
    expect(k.level.catTile).toBe(door);
  });

  test('a guest sees the rush and the cat', () => {
    const k = rushing();
    const { game: guest } = newGame('dinner-rush');
    guest.importWorld(JSON.parse(JSON.stringify(k.game.exportWorld())));
    expect([...guest.rushOrders]).toEqual([...k.game.rushOrders]);
    expect(guest.rushLeft).toBeCloseTo(k.game.rushLeft, 1);
    expect(guest.level.catTile!.index).toBe(k.level.catTile!.index);
    expect(guest.level.catTile!.solid).toBe(true);
  });

  test('going back to the menu removes the cat', () => {
    const k = rushing();
    k.game.toTitle();
    expect(k.level.catTile).toBeNull();
    expect(k.game.rushOrders.size).toBe(0);
  });
});
