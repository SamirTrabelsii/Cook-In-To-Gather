import { describe, expect, test } from 'vitest';
import { Kitchen } from './harness';

describe('pings', () => {
  test('the icon fits the spot', () => {
    const k = new Kitchen('nonna');
    const icon = () => k.game.pings.find((p) => p.cook === k.me.index)!.icon;
    const cases: [() => void, string][] = [
      [() => k.stand(k.crate('tomato')), '🍅'],
      [() => k.stand(k.tile('compost')), '♻️'],
      [() => k.stand(k.tile('seeds')), '🌱'],
      [
        () => {
          const p = k.ripe('basil');
          p.plant!.growth = 0.3;
          p.plant!.water = 0;
          k.stand(p);
        },
        '💧',
      ],
      [() => k.stand(k.ripe('basil')), '🧺'],
    ];
    for (const [setup, want] of cases) {
      k.game.pings = [];
      setup();
      k.ping();
      expect(icon()).toBe(want);
    }
  });

  test('one ping per cook, a short cooldown, gone after 3 s', () => {
    const k = new Kitchen('nonna');
    k.stand(k.crate('tomato'));
    k.ping();
    k.stand(k.crate('cheese'));
    k.ping();
    expect(k.game.pings.map((p) => p.icon)).toEqual(['🍅']);
    k.run(0.5);
    k.ping();
    expect(k.game.pings.map((p) => p.icon)).toEqual(['🧀']);
    k.stand(k.tile('compost'), k.friend);
    k.ping(k.friend);
    expect(k.game.pings.length).toBe(2);
    k.run(3.1);
    expect(k.game.pings.length).toBe(0);
  });

  test('the Ping control sends a ping', () => {
    const k = new Kitchen('nonna');
    let pressed = false;
    k.run(0.1, (d, o) => {
      if (d === 'kb1' && !pressed) o.ping = pressed = true;
    });
    expect(k.game.pings.length).toBe(1);
    expect(k.game.pings[0].cook).toBe(k.me.index);
    expect(k.sounds).toContain('ping');
  });
});

describe('solo and training', () => {
  test('a lone player gets two cooks and swaps between them', () => {
    const k = new Kitchen('first-shift', ['kb1']);
    expect(k.game.solo).toBe(true);
    const mine = () => k.game.cooks.filter((c) => c.control === 'kb1' && c.active);
    expect(mine().length).toBe(1);
    const before = mine()[0].index;
    let pressed = false;
    k.run(0.2, (d, o) => {
      if (d === 'kb1' && !pressed) o.swap = pressed = true;
    });
    expect(mine()[0].index).not.toBe(before);
  });

  test('two players are not solo and get no extra time', () => {
    const k = new Kitchen('first-shift');
    expect(k.game.solo).toBe(false);
  });

  test('Training: no clock, 3 set orders, then the round ends', () => {
    const k = new Kitchen('training', ['kb1']);
    const t0 = k.game.timeLeft;
    k.wait(30);
    expect(k.game.timeLeft).toBe(t0);
    expect(k.game.expired).toBe(0);
    expect(k.game.guide).not.toBeNull();
    const plate = () => {
      const spot = k.freeCounter();
      k.grab(k.tile('plates'));
      k.grab(spot);
      return spot;
    };
    for (const recipe of ['slices', 'salad', 'slices']) {
      k.wait(2);
      expect(k.game.orders[0]?.recipe).toBe(recipe);
      const spot = plate();
      for (const ing of recipe === 'salad' ? (['tomato', 'cabbage'] as const) : (['tomato'] as const)) {
        k.chopped(ing);
        k.grab(spot);
      }
      k.grab(spot);
      const before = k.game.score;
      k.grab(k.tile('serve'));
      expect(k.game.score).toBeGreaterThan(before);
    }
    k.wait(2);
    expect(k.game.state).toBe('over');
  });
  test('Training: one hint at a time, from walking to serving', () => {
    const k = new Kitchen('training', ['kb1']);
    const step = () => {
      k.wait(0.1);
      return k.game.guide?.step;
    };
    expect(step()).toBe('move');
    // Standing still keeps the walking hint; walking with the real controls clears it.
    k.wait(2);
    expect(step()).toBe('move');
    k.run(0.6, (d, o) => {
      if (d === 'kb1') o.mx = 1;
    });
    expect(step()).toBe('take');
    k.grab(k.crate('tomato'));
    expect(step()).toBe('board');
    const board = k.tile('board', (t) => !t.item);
    k.grab(board);
    expect(step()).toBe('chop');
    k.hold(board, 2);
    expect(step()).toBe('plate');
    const spot = k.freeCounter();
    k.grab(k.tile('plates'));
    k.grab(spot);
    k.grab(board);
    expect(step()).toBe('plate');
    k.grab(spot);
    expect(step()).toBe('serve');
    k.grab(spot);
    expect(step()).toBe('serve');
    k.grab(k.tile('serve'));
    k.wait(2);
    // The next order starts at "take": walking is never asked again.
    expect(step()).toBe('take');
  });

  test('Training: picking something up also counts as walking', () => {
    const k = new Kitchen('training', ['kb1']);
    k.wait(0.1);
    expect(k.game.guide?.step).toBe('move');
    k.me.held = null;
    k.grab(k.crate('tomato'));
    k.wait(0.1);
    expect(k.game.guide?.step).toBe('board');
  });
});
