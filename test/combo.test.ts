import { describe, expect, test } from 'vitest';
import { COMBO_MAX, COMBO_TIP, COMBO_WINDOW, comboBonus, tickGap } from '../src/game';
import { RECIPES } from '../src/levels';
import { Kitchen } from './harness';

/** Make a plate of tomato slices and serve it; returns the points it earned. */
function serveSlices(k: Kitchen): number {
  const plate = k.tile('plates');
  k.chopped('tomato');
  k.grab(k.freeCounter());
  const spot = k.level.tiles.find((t) => t.item?.kind === 'ingredient' && t.item.chopped)!;
  k.grab(plate);
  k.grab(spot);
  return k.serve('slices');
}

describe('combo', () => {
  test('orders served within 8 s of each other build a combo, each step adds a tip', () => {
    const k = new Kitchen('first-shift');
    k.game.orders = [];
    const first = serveSlices(k);
    expect(k.game.combo).toBe(1);
    k.wait(3);
    const second = serveSlices(k);
    expect(k.game.combo).toBe(2);
    // Same dish, same (full) speed tip: the only difference is the combo bonus.
    expect(second - first).toBe(COMBO_TIP);
    expect(k.game.lastServe).toMatchObject({ combo: 2, pts: second });
    expect(k.toast).toContain('Combo ×2');
    expect(k.sounds).toContain('combo');
  });

  test('the combo goes up to ×4 and stays there', () => {
    const k = new Kitchen('first-shift');
    const combos: number[] = [];
    for (let n = 0; n < 6; n++) {
      serveSlices(k);
      combos.push(k.game.combo);
      k.wait(2);
    }
    expect(combos).toEqual([1, 2, 3, 4, 4, 4]);
    expect(k.game.bestCombo).toBe(COMBO_MAX);
    expect(comboBonus(4)).toBe(3 * COMBO_TIP);
    expect(comboBonus(9)).toBe(3 * COMBO_TIP);
    expect(comboBonus(1)).toBe(0);
  });

  test('waiting longer than 8 s breaks the combo', () => {
    const k = new Kitchen('first-shift');
    serveSlices(k);
    k.wait(2);
    serveSlices(k);
    expect(k.game.combo).toBe(2);
    const v = k.game.version;
    k.wait(COMBO_WINDOW + 0.1);
    expect(k.game.combo).toBe(0);
    expect(k.game.version).toBeGreaterThan(v);
    const pts = serveSlices(k);
    expect(k.game.combo).toBe(1);
    expect(pts).toBeLessThanOrEqual(RECIPES.slices.points + 10);
    expect(k.game.bestCombo).toBe(2);
  });

  test('a new round starts with no combo', () => {
    const k = new Kitchen('first-shift');
    serveSlices(k);
    serveSlices(k);
    k.game.start();
    expect([k.game.combo, k.game.comboLeft, k.game.bestCombo, k.game.lastServe]).toEqual([0, 0, 0, null]);
  });
});

describe('burn warning', () => {
  test('ticks speed up as the food gets closer to burning', () => {
    expect(tickGap(0.31)).toBeGreaterThan(tickGap(0.6));
    expect(tickGap(0.6)).toBeGreaterThan(tickGap(0.99));
    expect(tickGap(0.99)).toBeLessThan(0.2);
  });

  test('a pot about to burn ticks more and more often', () => {
    const k = new Kitchen('soup-kitchen');
    const stove = k.tile('stove', (t) => !!t.item);
    for (let n = 0; n < 3; n++) {
      k.chopped('onion');
      k.grab(stove);
    }
    k.wait(9.1); // cooked
    const ticks = (seconds: number) => {
      const before = k.sounds.filter((s) => s === 'tick').length;
      k.wait(seconds);
      return k.sounds.filter((s) => s === 'tick').length - before;
    };
    expect(ticks(3.5)).toBe(0); // no warning yet (burn ≤ 0.3)
    const early = ticks(3);
    k.wait(2.5);
    const late = ticks(3);
    expect(early).toBeGreaterThan(0);
    expect(late).toBeGreaterThan(early);
  });
});
