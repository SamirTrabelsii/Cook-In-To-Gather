import { describe, expect, test } from 'vitest';
import type { Tile } from '../src/types';
import { Kitchen, newGame } from './harness';

/** A raw cheese pizza in the cook's hands. */
function pizzaInHand(k: Kitchen): void {
  const [a, b] = k.tiles('board');
  k.grab(k.crate('dough'));
  k.grab(a);
  k.hold(a, 1.5);
  k.chopped('cheese', b);
  k.grab(a);
  k.grab(a);
}
/** Let one oven's fire die. */
const cold = (oven: Tile): void => {
  oven.progress = 0;
};
const feed = (k: Kitchen, oven: Tile): void => {
  k.grab(k.tile('woodpile'));
  k.grab(oven);
};

describe('wood-fired ovens (Italy)', () => {
  test('every Italy kitchen starts lit and has a woodpile', () => {
    for (const id of ['pizzeria', 'pasta-bar', 'nonna', 'pizza-festival']) {
      const k = new Kitchen(id);
      expect(k.tiles('woodpile').length, id).toBeGreaterThan(0);
      for (const oven of k.tiles('oven')) expect(oven.progress, id).toBe(1);
    }
  });

  test('the fire burns down and a log relights it', () => {
    const k = new Kitchen('pizzeria', ['kb1', 'kb2']);
    const oven = k.tile('oven');
    k.wait(20);
    expect(oven.progress).toBeCloseTo(0.5, 1);
    k.wait(21);
    expect(oven.progress).toBe(0);
    feed(k, oven);
    expect(oven.progress).toBe(1);
    expect(k.me.held).toBeNull();
  });

  test('alone, a log lasts longer', () => {
    const k = new Kitchen('pizzeria', ['kb1']);
    k.wait(41);
    expect(k.tile('oven').progress).toBeGreaterThan(0.25);
  });

  test('a cold oven does not bake, and a baked pizza does not burn in it', () => {
    const k = new Kitchen('pizzeria');
    const oven = k.tile('oven');
    pizzaInHand(k);
    cold(oven);
    k.grab(oven);
    k.wait(10);
    expect(oven.item!.cook).toBe(0);
    feed(k, oven);
    k.wait(8.2);
    expect(oven.item!.cook).toBe(1);
    cold(oven);
    k.wait(30);
    expect(k.game.burnt).toBe(0);
  });

  test('no log on a high fire, and logs are not food', () => {
    const k = new Kitchen('pizzeria');
    feed(k, k.tile('oven'));
    expect(k.toast).toBe('The fire is high already');
    expect(k.me.held!.kind).toBe('log');
    k.grab(k.tile('serve'));
    expect(k.toast).toBe('Logs are for the oven');
    k.grab(k.tile('woodpile'));
    expect(k.me.held).toBeNull();
  });

  test('a guest sees the fire', () => {
    const k = new Kitchen('pizzeria');
    k.wait(12);
    const { game: guest } = newGame('pizzeria');
    guest.importWorld(JSON.parse(JSON.stringify(k.game.exportWorld())));
    const i = k.tile('oven').index;
    expect(guest.level.tiles[i].progress).toBeCloseTo(k.game.level.tiles[i].progress, 2);
    k.wait(12);
    guest.applyProgress(k.game.progressWire());
    expect(guest.level.tiles[i].progress).toBeCloseTo(k.game.level.tiles[i].progress, 2);
  });

  test('other worlds have ovens and fires only where Italy does', () => {
    expect(new Kitchen('soup-kitchen').tiles('woodpile')).toEqual([]);
  });
});
