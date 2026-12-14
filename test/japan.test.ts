import { describe, expect, test } from 'vitest';
import { BELT_TIME } from '../src/level';
import { Kitchen, newGame } from './harness';

describe('bowls (Ramen Stall)', () => {
  test('noodles boil into ramen that takes ramen toppings', () => {
    const k = new Kitchen('ramen-stall');
    const stove = k.tile('stove', (t) => !!t.item);
    k.grab(k.crate('noodles'));
    k.grab(stove);
    expect(stove.item!.contents).toEqual(['noodles']);
    k.wait(9.1);
    k.grab(k.tile('plates'));
    k.grab(stove);
    expect(k.me.held!.soup).toBe('noodles');
    const spot = k.freeCounter();
    k.grab(spot);
    k.chopped('egg');
    k.grab(spot);
    k.chopped('fish');
    k.grab(spot);
    expect(spot.item!.contents).toEqual(['egg', 'fish']);
    k.grab(spot);
    expect(k.serve('fishRamen')).toBeGreaterThanOrEqual(60);
  });

  test('a rice bowl is a different dish from ramen with the same topping', () => {
    const k = new Kitchen('ramen-stall');
    const stove = k.tile('stove', (t) => !!t.item);
    k.grab(k.crate('rice'));
    k.grab(stove);
    k.wait(9.1);
    k.grab(k.tile('plates'));
    k.grab(stove);
    const spot = k.freeCounter();
    k.grab(spot);
    k.chopped('egg');
    k.grab(spot);
    k.grab(spot);
    // Only egg ramen is ordered, not an egg rice bowl.
    k.game.orders = [];
    k.order('ramen');
    const before = k.game.score;
    k.grab(k.tile('serve'));
    expect(k.game.score).toBeLessThanOrEqual(before);
    expect(k.serve('tamagoDon')).toBeGreaterThanOrEqual(40);
  });

  test('toppings that do not suit a bowl are refused with its name', () => {
    const k = new Kitchen('ramen-stall');
    const stove = k.tile('stove', (t) => !!t.item);
    k.grab(k.crate('noodles'));
    k.grab(stove);
    k.wait(9.1);
    k.grab(k.tile('plates'));
    k.grab(stove);
    const spot = k.freeCounter();
    k.grab(spot);
    // Raw egg first.
    k.grab(k.crate('egg'));
    k.grab(spot);
    expect(k.toast).toBe('Chop it first');
    k.chopHeld();
    k.grab(spot);
    k.chopped('egg');
    k.grab(spot);
    expect(k.toast).toBe('It already has egg');
  });
});

describe('sushi mat (Sushi Train)', () => {
  /** Cook rice in the pot and bring the pot to the cook's hands. */
  function cookedRice(k: Kitchen) {
    const stove = k.tile('stove', (t) => !!t.item);
    k.grab(k.crate('rice'));
    k.grab(stove);
    k.wait(9.1);
    k.grab(stove);
    return stove;
  }

  test('nori, rice and a filling roll into sushi', () => {
    const k = new Kitchen('sushi-train');
    const mat = k.tile('mat');
    k.grab(k.crate('nori'));
    k.grab(mat);
    expect(mat.item!.kind).toBe('sushi');
    // Rolling an empty sheet does nothing.
    k.hold(mat, 2);
    expect(mat.item!.chopped).toBe(false);
    cookedRice(k);
    k.grab(mat);
    expect(mat.item!.soup).toBe('rice');
    expect(k.me.held!.kind).toBe('pot');
    expect(k.me.held!.contents).toEqual([]);
    const stove = k.tile('stove', (t) => !t.item);
    k.grab(stove);
    k.chopped('fish');
    k.grab(mat);
    k.chopped('cucumber');
    k.grab(mat);
    expect(mat.item!.contents).toEqual(['cucumber', 'fish']);
    k.hold(mat, 1);
    expect(mat.item!.chopped).toBe(false);
    k.hold(mat, 0.7);
    expect(mat.item!.chopped).toBe(true);
    k.grab(mat);
    expect(k.serve('rainbowRoll')).toBeGreaterThanOrEqual(60);
  });

  test('unrolled sushi cannot be served, and sushi never goes on a plate', () => {
    const k = new Kitchen('sushi-train');
    const mat = k.tile('mat');
    k.grab(k.crate('nori'));
    k.grab(mat);
    k.grab(mat);
    k.order('kappa');
    k.grab(k.tile('serve'));
    expect(k.toast).toBe('Roll it on the mat first');
    k.grab(mat);
    k.grab(k.tile('plates'));
    k.grab(mat);
    expect(k.toast).toBe('Sushi is served as it is');
  });

  test('wrong things on the mat or in the roll are refused', () => {
    const k = new Kitchen('sushi-train');
    const mat = k.tile('mat');
    k.grab(k.crate('fish'));
    k.grab(mat);
    expect(k.toast).toBe('Mats are for sushi: start with nori');
    k.grab(k.tile('bin'));
    k.grab(k.crate('nori'));
    k.grab(k.tile('board'));
    expect(k.toast).toBe('Nori goes on a sushi mat');
    k.grab(mat);
    k.grab(k.crate('fish'));
    k.grab(mat);
    expect(k.toast).toBe('Chop it first');
  });
});

describe('conveyor belts', () => {
  test('carry an item one tile per BELT_TIME to the end of the line', () => {
    const k = new Kitchen('sushi-train');
    const line = k.level.beltTiles.filter((t) => t.j === 3).sort((a, b) => a.i - b.i);
    expect(line).toHaveLength(4);
    k.grab(k.crate('fish'));
    k.grab(line[0]);
    expect(line[0].item?.ingredient).toBe('fish');
    k.wait(BELT_TIME + 0.05);
    expect(line[1].item?.ingredient).toBe('fish');
    expect(line[0].item).toBeNull();
    k.wait(BELT_TIME * 4);
    expect(line[3].item?.ingredient).toBe('fish');
    // The end of the line runs into the floor, so it stays there to be picked up.
    k.grab(line[3]);
    expect(k.me.held?.ingredient).toBe('fish');
  });

  test('a full belt queues: items wait behind one another', () => {
    const k = new Kitchen('sushi-train');
    const line = k.level.beltTiles.filter((t) => t.j === 3).sort((a, b) => a.i - b.i);
    for (let n = 0; n < 5; n++) {
      k.grab(k.crate(n % 2 ? 'cucumber' : 'rice'));
      k.grab(line[0]);
      k.wait(BELT_TIME + 0.05);
    }
    k.wait(BELT_TIME * 5);
    // Listed from the start of the line; the first rice is at the far end. The fifth didn't fit.
    expect(line.map((t) => t.item?.ingredient)).toEqual(['cucumber', 'rice', 'cucumber', 'rice']);
    expect(k.me.held?.ingredient).toBe('rice');
  });

  test('belts only feed other belts or counters, in every kitchen', async () => {
    const { LEVELS } = await import('../src/levels');
    for (const def of LEVELS) {
      const k = new Kitchen(def.id);
      for (const t of k.level.beltTiles) if (t.next) expect(['belt', 'counter']).toContain(t.next.kind);
    }
  });

  test('a guest sees items move along the belt', () => {
    const k = new Kitchen('sushi-train');
    const { game: guest } = newGame('sushi-train');
    const line = k.level.beltTiles.filter((t) => t.j === 3).sort((a, b) => a.i - b.i);
    k.grab(k.crate('fish'));
    k.grab(line[0]);
    k.wait(BELT_TIME * 1.5);
    guest.importWorld(JSON.parse(JSON.stringify(k.game.exportWorld())));
    guest.applyProgress(JSON.parse(JSON.stringify(k.game.progressWire())));
    const g = guest.level.tiles[line[1].index];
    expect(g.item?.ingredient).toBe('fish');
    expect(g.progress).toBeCloseTo(line[1].progress, 2);
    expect(g.progress).toBeGreaterThan(0.3);
  });

  test('a guest sees sushi on the mat as it is (rice, fillings, rolled or not)', () => {
    const k = new Kitchen('sushi-train');
    const [a, b] = k.tiles('mat');
    k.grab(k.crate('nori'));
    k.grab(a);
    a.item!.soup = 'rice';
    a.item!.contents = ['fish'];
    k.grab(k.crate('nori'));
    k.grab(b);
    b.item!.soup = 'rice';
    b.item!.contents = ['cucumber'];
    b.item!.chopped = true;
    const { game: guest } = newGame('sushi-train');
    guest.importWorld(JSON.parse(JSON.stringify(k.game.exportWorld())));
    for (const t of [a, b]) {
      const it = guest.level.tiles[t.index].item!;
      expect([it.kind, it.soup, it.contents, it.chopped]).toEqual([t.item!.kind, t.item!.soup, t.item!.contents, t.item!.chopped]);
    }
  });
});
