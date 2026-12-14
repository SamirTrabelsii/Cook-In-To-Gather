import { describe, expect, test } from 'vitest';
import { Kitchen } from './harness';

/** Roll dough into a base on a board and leave it there. */
function base(k: Kitchen) {
  const board = k.tiles('board')[0];
  k.grab(k.crate('dough'));
  k.grab(board);
  k.hold(board, 1.5);
  return board;
}

describe('pizza (Pizzeria)', () => {
  test('dough rolled on a board becomes a pizza base', () => {
    const k = new Kitchen('pizzeria');
    const board = base(k);
    expect(board.item!.kind).toBe('pizza');
    expect(board.item!.contents).toEqual([]);
    expect(k.toast).toBe('Pizza base! Add toppings');
  });

  test('margherita: toppings, 8 s in the oven, served without a plate', () => {
    const k = new Kitchen('pizzeria');
    const board = base(k);
    const other = k.tiles('board')[1];
    k.chopped('tomato', other);
    k.grab(board);
    k.chopped('cheese', other);
    k.grab(board);
    expect(board.item!.contents).toEqual(['cheese', 'tomato']);
    k.grab(board);
    k.grab(k.tile('serve'));
    expect(k.toast).toBe('Bake it in the oven first');
    const oven = k.tile('oven');
    k.grab(oven);
    k.wait(7.9);
    expect(oven.item!.cook).toBeLessThan(1);
    k.wait(0.2);
    expect(oven.item!.cook).toBe(1);
    k.grab(oven);
    expect(k.serve('margherita')).toBeGreaterThanOrEqual(45);
  });

  test('a baked pizza burns 10 s later', () => {
    const k = new Kitchen('pizzeria');
    const board = base(k);
    k.chopped('cheese', k.tiles('board')[1]);
    k.grab(board);
    k.grab(board);
    const oven = k.tile('oven');
    k.grab(oven);
    k.wait(8.1 + 9.8);
    expect(k.game.burnt).toBe(0);
    k.wait(0.3);
    expect(k.game.burnt).toBe(1);
    expect(k.toast).toBe('The pizza burnt! Compost it');
    k.grab(oven);
    k.grab(k.tile('serve'));
    expect(k.toast).toBe("It's burnt! Compost it");
  });

  test('oven and topping rules', () => {
    const k = new Kitchen('pizzeria');
    const oven = k.tile('oven');
    k.grab(k.crate('dough'));
    k.grab(oven);
    expect(k.toast).toBe('Roll the dough on a board first');
    k.grab(k.tile('bin'));
    const board = base(k);
    k.grab(board);
    k.grab(oven);
    expect(k.toast).toBe('Add a topping first');
    k.grab(board);
    k.chopped('tomato', k.tiles('board')[1]);
    k.grab(board);
    k.chopped('tomato', k.tiles('board')[1]);
    k.grab(board);
    expect(k.toast).toBe('It already has tomato');
  });

  test('a pizza never goes on a plate (Pasta Bar has both)', () => {
    const k = new Kitchen('pasta-bar');
    const board = base(k);
    k.grab(k.tile('plates'));
    k.grab(board);
    expect(k.toast).toBe('Pizzas are served as they are');
  });

  test('a raw tomato is not a topping', () => {
    const k = new Kitchen('pizzeria');
    const board = base(k);
    k.grab(k.crate('tomato'));
    k.grab(board);
    expect(k.toast).toBe('Chop it first');
  });

  test('pizzas do not send back dirty plates', () => {
    const k = new Kitchen('pasta-bar');
    const board = k.tiles('board')[0];
    k.grab(k.crate('dough'));
    k.grab(board);
    k.hold(board, 1.5);
    k.chopped('tomato', k.tiles('board')[1]);
    k.grab(board);
    k.chopped('cheese', k.tiles('board')[1]);
    k.grab(board);
    k.grab(board);
    k.grab(k.tile('oven'));
    k.wait(8.1);
    k.grab(k.tile('oven'));
    k.serve('margherita');
    k.wait(8);
    expect(k.tile('return').count).toBe(0);
  });
});

describe('pasta (Pasta Bar)', () => {
  test('one pack fills a pot, boils in 9 s, takes up to 2 toppings', () => {
    const k = new Kitchen('pasta-bar');
    const stove = k.tile('stove', (t) => !!t.item);
    k.grab(k.crate('pasta'));
    k.grab(k.tiles('board')[0]);
    expect(k.toast).toBe('Pasta goes straight in a pot');
    k.grab(stove);
    expect(stove.item!.contents).toEqual(['pasta']);
    k.grab(k.crate('pasta'));
    k.grab(stove);
    expect(k.toast).toBe('The pot is full');
    k.grab(k.tile('bin'));
    k.grab(k.tile('plates'));
    k.grab(stove);
    expect(k.toast).toBe("The pasta isn't ready");
    k.wait(9.1);
    k.grab(stove);
    expect(k.me.held!.soup).toBe('pasta');
    const spot = k.freeCounter();
    k.grab(spot);
    k.chopped('tomato');
    k.grab(spot);
    expect(spot.item!.contents).toEqual(['tomato']);
    k.grab(spot);
    expect(k.serve('pomodoro')).toBeGreaterThanOrEqual(40);
  });

  test('raw pasta cannot go on a plate', () => {
    const k = new Kitchen('pasta-bar');
    const spot = k.freeCounter();
    k.grab(k.tile('plates'));
    k.grab(spot);
    k.grab(k.crate('pasta'));
    k.grab(spot);
    expect(k.toast).toBe('Boil the pasta in a pot first');
  });
});

describe("Nonna's Garden dishes", () => {
  test('pesto: pasta with chopped basil and mozzarella; a third topping is refused', () => {
    const k = new Kitchen('nonna');
    const stove = k.tile('stove', (t) => !!t.item);
    k.grab(k.crate('pasta'));
    k.grab(stove);
    k.wait(9.1);
    k.grab(k.tile('plates'));
    k.grab(stove);
    const spot = k.freeCounter();
    k.grab(spot);
    k.grab(k.ripe('basil'));
    k.grab(spot);
    expect(k.toast).toBe('Chop it first');
    k.chopHeld();
    k.grab(spot);
    k.chopped('cheese');
    k.grab(spot);
    expect(spot.item!.contents).toEqual(['basil', 'cheese']);
    k.chopped('tomato');
    k.grab(spot);
    expect(k.toast).toBe('That pasta has enough toppings');
    k.grab(k.tile('bin'));
    k.grab(spot);
    expect(k.serve('pesto')).toBeGreaterThanOrEqual(55);
  });

  test('caprese salad and pizza basilico both use basil', () => {
    const k = new Kitchen('nonna');
    const spot = k.freeCounter();
    k.grab(k.tile('plates'));
    k.grab(spot);
    for (const ing of ['tomato', 'cheese'] as const) {
      k.chopped(ing);
      k.grab(spot);
    }
    k.grab(k.ripe('basil'));
    k.chopHeld();
    k.grab(spot);
    k.grab(spot);
    expect(k.serve('caprese')).toBeGreaterThanOrEqual(45);

    const board = k.tiles('board')[0];
    k.grab(k.crate('dough'));
    k.grab(board);
    k.hold(board, 1.5);
    const other = k.tiles('board')[1];
    for (const ing of ['tomato', 'cheese'] as const) {
      k.chopped(ing, other);
      k.grab(board);
    }
    k.grab(k.ripe('basil'));
    k.chopHeld(other);
    k.grab(board);
    expect(board.item!.contents).toEqual(['basil', 'cheese', 'tomato']);
    k.grab(board);
    k.grab(k.tile('oven'));
    k.wait(8.1);
    k.grab(k.tile('oven'));
    expect(k.serve('basilPizza')).toBeGreaterThanOrEqual(60);
  });
});
