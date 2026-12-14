import { describe, expect, test } from 'vitest';
import { Kitchen } from './harness';

describe('compost and fertiliser', () => {
  test('3 scraps make a fertiliser bag worth 5 points', () => {
    const k = new Kitchen('nonna');
    const bin = k.tile('compost');
    k.grab(bin);
    expect(k.toast).toBe('Scraps go in here');
    for (let n = 0; n < 2; n++) {
      k.grab(k.crate('tomato'));
      k.grab(bin);
    }
    expect(bin.count).toBe(0);
    expect(bin.progress).toBeCloseTo(2 / 3);
    k.grab(bin);
    expect(k.toast).toBe('Not enough scraps yet');
    k.grab(k.crate('tomato'));
    k.grab(bin);
    expect(bin.count).toBe(1);
    expect(k.game.composted).toBe(1);
    expect(k.game.score).toBe(5);
  });

  test('burnt food counts double; a pot is emptied and stays in hand', () => {
    const k = new Kitchen('nonna');
    const bin = k.tile('compost');
    const stove = k.tile('stove', (t) => !!t.item);
    k.grab(k.crate('pasta'));
    k.grab(stove);
    k.wait(9.1 + 12.1);
    k.grab(stove);
    k.grab(bin);
    expect(k.me.held!.kind).toBe('pot');
    expect(k.me.held!.contents).toEqual([]);
    expect(bin.progress).toBeCloseTo(2 / 3);
    k.grab(stove);
    k.grab(k.tile('plates'));
    k.grab(bin);
    expect(k.toast).toBe('Plates go back, not in the compost');
  });

  test('the bin holds 3 bags at most', () => {
    const k = new Kitchen('nonna');
    const bin = k.tile('compost');
    for (let n = 0; n < 12; n++) {
      k.grab(k.crate('tomato'));
      k.grab(bin);
    }
    expect(bin.count).toBe(3);
    expect(k.game.composted).toBe(3);
    expect(k.toast).toBe('The compost is full. Use the fertiliser!');
  });

  test('fertiliser doubles growth and halves drying', () => {
    const k = new Kitchen('nonna');
    const [a, b] = k.tiles('planter');
    for (const p of [a, b]) {
      k.grab(k.tile('seeds'));
      k.grab(p);
    }
    k.grab(k.crate('tomato'));
    k.grab(a);
    expect(k.toast).toBe('Planters take seeds, water and fertiliser');
    k.grab(k.tile('bin'));
    const bin = k.tile('compost');
    bin.count = 1;
    k.grab(bin);
    expect(k.me.held!.kind).toBe('fert');
    k.grab(a);
    expect(a.plant!.fert).toBe(true);
    bin.count = 1;
    k.grab(bin);
    k.grab(a);
    expect(k.toast).toBe('Already fertilised');
    a.plant!.water = b.plant!.water = 1;
    k.wait(7.6);
    expect(a.plant!.growth).toBe(1);
    expect(b.plant!.growth).toBeCloseTo(7.6 / 15, 1);
    expect(a.plant!.water).toBeCloseTo(1 - 7.6 / 24, 1);
    expect(b.plant!.water).toBeCloseTo(1 - 7.6 / 12, 1);
  });

  test('fertilising needs a plant that is still growing', () => {
    const k = new Kitchen('nonna');
    const p = k.tile('planter');
    const bin = k.tile('compost');
    bin.count = 1;
    k.grab(bin);
    k.grab(p);
    expect(k.toast).toBe('Plant a seed first');
    k.ripe('basil', p);
    k.grab(p);
    expect(k.toast).toBe("It's ripe already. Harvest it!");
  });

  test('Greenhouse has a compost bin too', () => {
    const k = new Kitchen('greenhouse');
    expect(k.tiles('compost').length).toBe(1);
  });
});

describe('weather', () => {
  test('rain keeps every planter wet', () => {
    const k = new Kitchen('nonna');
    const ps = k.tiles('planter');
    for (const p of ps) k.ripe('basil', p).plant!.growth = 0;
    for (const p of ps) p.plant!.water = 0;
    k.weather('rain');
    k.wait(3);
    for (const p of ps) {
      expect(p.plant!.water).toBe(1);
      expect(p.plant!.growth).toBeCloseTo(3 / 15, 1);
    }
  });

  test('a heatwave dries soil 3 times faster', () => {
    const k = new Kitchen('nonna');
    const p = k.ripe('basil');
    p.plant!.growth = 0;
    k.weather('heat');
    k.wait(2);
    expect(p.plant!.water).toBeCloseTo(0.5, 1);
  });

  test('weather comes by itself, lasts 18 s, only in garden kitchens', () => {
    const k = new Kitchen('nonna');
    k.startWeatherSoon();
    k.wait(1);
    expect(k.game.weather).not.toBe('clear');
    expect(['rain', 'heat']).toContain(k.game.weather);
    k.wait(16.5);
    expect(k.game.weather).not.toBe('clear');
    k.wait(1.2);
    expect(k.game.weather).toBe('clear');

    const plain = new Kitchen('pizzeria');
    plain.startWeatherSoon();
    plain.wait(5);
    expect(plain.game.weather).toBe('clear');
  });

  test('no new weather in the last 20 s of a round', () => {
    const k = new Kitchen('greenhouse');
    k.game.timeLeft = 19;
    k.startWeatherSoon();
    k.wait(2);
    expect(k.game.weather).toBe('clear');
  });
});
