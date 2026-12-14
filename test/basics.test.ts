import { describe, expect, test } from 'vitest';
import { Kitchen } from './harness';

describe('chopping and salads (First Shift)', () => {
  test('chopping takes 1.4 s of holding Chop', () => {
    const k = new Kitchen('first-shift');
    const board = k.tile('board');
    k.grab(k.crate('tomato'));
    k.grab(board);
    k.hold(board, 1.2);
    expect(board.item!.chopped).toBe(false);
    k.hold(board, 0.25);
    expect(board.item!.chopped).toBe(true);
  });

  test('a salad is built on a plate and served for points plus a tip', () => {
    const k = new Kitchen('first-shift');
    const spot = k.freeCounter();
    k.grab(k.tile('plates'));
    k.grab(spot);
    k.chopped('tomato');
    k.grab(spot);
    k.chopped('cabbage');
    k.grab(spot);
    expect(spot.item!.contents).toEqual(['cabbage', 'tomato']);
    k.grab(spot);
    const gained = k.serve('salad');
    expect(gained).toBeGreaterThanOrEqual(30);
    expect(gained).toBeLessThanOrEqual(40);
    expect(k.game.served).toBe(1);
    expect(k.me.held).toBeNull();
  });

  test('wrong moves are refused with a reason', () => {
    const k = new Kitchen('first-shift');
    const spot = k.freeCounter();
    k.grab(k.tile('plates'));
    k.grab(spot);
    k.grab(k.crate('tomato'));
    k.grab(spot);
    expect(k.toast).toBe('Chop it first');
    k.grab(k.tile('serve'));
    expect(k.toast).toBe('Put the food on a plate');
    k.grab(k.crate('cabbage'));
    expect(k.toast).toBe('That goes in the bin');
    k.grab(k.tile('bin'));
    expect(k.me.held).toBeNull();
  });

  test('an empty plate or a dish nobody ordered is refused', () => {
    const k = new Kitchen('first-shift');
    k.game.orders.length = 0;
    k.grab(k.tile('plates'));
    k.grab(k.tile('serve'));
    expect(k.toast).toBe('The plate is empty');
    const spot = k.freeCounter();
    k.grab(spot);
    k.chopped('tomato');
    k.grab(spot);
    k.grab(spot);
    k.grab(k.tile('serve'));
    expect(k.toast).toBe('Nobody ordered that');
  });

  test('the same vegetable twice does not fit on a salad', () => {
    const k = new Kitchen('first-shift');
    const spot = k.freeCounter();
    k.grab(k.tile('plates'));
    k.grab(spot);
    k.chopped('tomato');
    k.grab(spot);
    k.chopped('tomato');
    k.grab(spot);
    expect(spot.item!.contents).toEqual(['tomato']);
  });

  test('orders that run out cost 10 points, never going below 0', () => {
    const k = new Kitchen('first-shift');
    k.game.orders.length = 0;
    k.game.score = 50;
    k.order('slices');
    k.game.orders[0].time = 0.5;
    k.wait(1);
    expect(k.game.expired).toBe(1);
    expect(k.game.score).toBe(40);
    k.game.score = 4;
    k.order('slices');
    k.game.orders[0].time = 0.5;
    k.wait(1);
    expect(k.game.score).toBe(0);
  });
});

describe('soups, burning and dishes (Soup Kitchen)', () => {
  test('3 chopped tomatoes cook in 9 s and pour into a plate', () => {
    const k = new Kitchen('soup-kitchen');
    const stove = k.tile('stove', (t) => !!t.item);
    const pot = stove.item!;
    for (let n = 0; n < 3; n++) {
      k.chopped('tomato');
      k.grab(stove);
    }
    expect(pot.contents).toEqual(['tomato', 'tomato', 'tomato']);
    k.wait(8.8);
    expect(pot.cook).toBeLessThan(1);
    k.wait(0.3);
    expect(pot.cook).toBe(1);
    expect(k.sounds).toContain('ding');
    k.grab(k.tile('plates'));
    k.grab(stove);
    expect(k.me.held!.soup).toBe('tomato');
    expect(pot.contents).toEqual([]);
    expect(k.serve('tomatoSoup')).toBeGreaterThanOrEqual(40);
  });

  test('a cooked soup burns 12 s later and must be binned', () => {
    const k = new Kitchen('soup-kitchen');
    const stove = k.tile('stove', (t) => !!t.item);
    for (let n = 0; n < 3; n++) {
      k.chopped('onion');
      k.grab(stove);
    }
    k.wait(9.1 + 12.1);
    expect(k.game.burnt).toBe(1);
    expect(k.sounds).toContain('alarm');
    k.grab(k.tile('plates'));
    k.grab(stove);
    expect(k.toast).toBe("It's burnt! Bin it");
    k.grab(k.freeCounter());
    k.grab(stove);
    k.grab(k.tile('bin'));
    expect(k.me.held!.contents).toEqual([]);
  });

  test('one kind of veg per pot, and only soup veg', () => {
    const k = new Kitchen('soup-kitchen');
    const stove = k.tile('stove', (t) => !!t.item);
    k.chopped('tomato');
    k.grab(stove);
    k.chopped('onion');
    k.grab(stove);
    expect(k.toast).toBe('One kind per pot');
  });

  test('half a pot is not soup yet', () => {
    const k = new Kitchen('soup-kitchen');
    const stove = k.tile('stove', (t) => !!t.item);
    k.chopped('tomato');
    k.grab(stove);
    k.wait(12);
    expect(stove.item!.cook).toBe(0);
    k.grab(k.tile('plates'));
    k.grab(stove);
    expect(k.toast).toBe('Soup needs 3 chopped veg');
  });

  test('served plates come back dirty 7 s later and are washed in 2 s', () => {
    const k = new Kitchen('soup-kitchen');
    const plates = k.tile('plates');
    const start = plates.count;
    const spot = k.freeCounter();
    k.grab(plates);
    k.grab(spot);
    k.chopped('tomato');
    k.grab(spot);
    k.grab(spot);
    k.serve('slices');
    expect(plates.count).toBe(start - 1);
    const hatch = k.tile('return');
    k.wait(6.8);
    expect(hatch.count).toBe(0);
    k.wait(0.3);
    expect(hatch.count).toBe(1);
    k.grab(hatch);
    expect(k.me.held!.dirty).toBe(true);
    k.grab(k.tile('serve'));
    expect(k.toast).toBe("Customers don't want dirty plates");
    const sink = k.tile('sink');
    k.grab(sink);
    k.hold(sink, 1.9);
    expect(sink.clean).toBe(0);
    k.hold(sink, 0.15);
    expect(sink.clean).toBe(1);
    k.grab(sink);
    expect(k.me.held!.kind).toBe('plate');
    expect(k.me.held!.dirty).toBe(false);
  });

  test('with no clean plates the rack says so', () => {
    const k = new Kitchen('soup-kitchen');
    const plates = k.tile('plates');
    plates.count = 0;
    k.grab(plates);
    expect(k.toast).toBe('No clean plates. Wash some!');
  });
});

describe('growing (Greenhouse)', () => {
  test('plant, water, ripen in 15 s, harvest', () => {
    const k = new Kitchen('greenhouse');
    const planter = k.tile('planter');
    k.grab(k.tile('seeds'));
    k.grab(planter);
    expect(planter.plant!.ing).toBe('carrot');
    k.wait(5);
    expect(planter.plant!.growth).toBe(0);
    k.grab(planter);
    expect(k.toast).toBe('It needs water!');
    const can = k.level.canTiles[0];
    k.grab(can);
    expect(k.me.held!.kind).toBe('can');
    k.grab(planter);
    expect(planter.plant!.water).toBe(1);
    // Soil dries in 12 s, then growth stops until watered again.
    k.wait(12.2);
    expect(planter.plant!.water).toBe(0);
    const g = planter.plant!.growth;
    expect(g).toBeCloseTo(12 / 15, 1);
    k.wait(2);
    expect(planter.plant!.growth).toBe(g);
    k.grab(planter);
    k.wait(3.1);
    expect(planter.plant!.growth).toBe(1);
    k.grab(k.freeCounter());
    k.grab(planter);
    expect(k.me.held!.ingredient).toBe('carrot');
    expect(planter.plant).toBeNull();
  });

  test('a can holds 3 waterings and refills at the sink', () => {
    const k = new Kitchen('greenhouse');
    const planter = k.tile('planter');
    k.grab(k.tile('seeds'));
    k.grab(planter);
    k.grab(k.level.canTiles[0]);
    for (let n = 0; n < 3; n++) k.grab(planter);
    k.grab(planter);
    expect(k.toast).toBe('The can is empty. Fill it at a sink');
    k.grab(k.tile('sink'));
    expect(k.me.held!.water).toBe(1);
  });

  test('a garden salad uses a harvested carrot', () => {
    const k = new Kitchen('greenhouse');
    const spot = k.freeCounter();
    k.grab(k.tile('plates'));
    k.grab(spot);
    for (const ing of ['tomato', 'cabbage'] as const) {
      k.chopped(ing);
      k.grab(spot);
    }
    k.grab(k.ripe('carrot'));
    k.chopHeld();
    k.grab(spot);
    expect(spot.item!.contents).toEqual(['cabbage', 'carrot', 'tomato']);
    k.grab(spot);
    expect(k.serve('garden')).toBeGreaterThanOrEqual(45);
  });
});
