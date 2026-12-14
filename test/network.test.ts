import { describe, expect, test } from 'vitest';
import type { Game } from '../src/game';
import { ICON } from '../src/ingredients';
import { ingCode, ingFromCode } from '../src/net/protocol';
import type { Ingredient } from '../src/types';
import { Kitchen, newGame } from './harness';

/** What a player can see on every tile: the item and its state, plants, counters. */
function view(game: Game): string[] {
  return game.level.tiles.map((t) => {
    const it = t.item;
    const item = it ? `${it.kind}:${it.ingredient ?? ''}:${it.contents.join('+')}:${it.soup ?? ''}:${it.chopped}:${it.dirty}` : '';
    const p = t.plant;
    return `${t.index}|${item}|${p ? `${p.ing}:${p.growth.toFixed(2)}:${p.water.toFixed(2)}:${p.fert}` : ''}|${t.count}|${t.clean}|${t.progress.toFixed(2)}`;
  });
}

/** Send the host's state to a fresh guest game through JSON, like the data channel does. */
function sendTo(host: Game, guest: Game): void {
  guest.importWorld(JSON.parse(JSON.stringify(host.exportWorld())));
  guest.applyProgress(JSON.parse(JSON.stringify(host.progressWire())));
}

describe('network messages', () => {
  test('every ingredient has its own one-letter code that round-trips', () => {
    const all = Object.keys(ICON) as Ingredient[];
    const codes = all.map(ingCode);
    expect(new Set(codes).size).toBe(all.length);
    for (const c of codes) expect(c).toHaveLength(1);
    for (const ing of all) expect(ingFromCode(ingCode(ing))).toBe(ing);
  });

  test('a busy Italian kitchen looks the same on the guest', () => {
    const k = new Kitchen('nonna');
    const host = k.game;
    // Pizza in the oven, pasta boiling, a plate of pasta, compost, plants, weather, pings.
    const board = k.tiles('board')[0];
    k.grab(k.crate('dough'));
    k.grab(board);
    k.hold(board, 1.5);
    k.chopped('tomato', k.tiles('board')[1]);
    k.grab(board);
    k.grab(board);
    k.grab(k.tile('oven'));
    k.grab(k.crate('pasta'));
    k.grab(k.tile('stove', (t) => !!t.item));
    k.wait(3);
    const [a, b] = k.tiles('planter');
    k.grab(k.tile('seeds'));
    k.grab(a);
    a.plant!.water = 0.6;
    a.plant!.fert = true;
    k.ripe('basil', b);
    const bin = k.tile('compost');
    for (let n = 0; n < 4; n++) {
      k.grab(k.crate('cheese'));
      k.grab(bin);
    }
    k.weather('heat');
    k.stand(a);
    k.ping();
    k.grab(k.tile('plates'));
    k.grab(k.freeCounter());

    const { game: guest } = newGame('nonna');
    sendTo(host, guest);
    expect(view(guest)).toEqual(view(host));
    expect(guest.weather).toBe('heat');
    expect(guest.composted).toBe(1);
    expect(guest.score).toBe(host.score);
    expect(guest.pings.map((p) => [p.icon, p.tile])).toEqual(host.pings.map((p) => [p.icon, p.tile]));
    const oven = k.tile('oven').index;
    expect(guest.level.tiles[oven].item!.cook).toBeCloseTo(host.level.tiles[oven].item!.cook, 2);
    expect(guest.orders).toEqual(host.orders.map((o) => ({ ...o, time: expect.closeTo(o.time, 1) })));
  });

  test('progress bars keep up between full world messages', () => {
    const k = new Kitchen('soup-kitchen');
    const { game: guest } = newGame('soup-kitchen');
    const stove = k.tile('stove', (t) => !!t.item);
    for (let n = 0; n < 3; n++) {
      k.chopped('onion');
      k.grab(stove);
    }
    sendTo(k.game, guest);
    k.wait(4.5);
    guest.applyProgress(JSON.parse(JSON.stringify(k.game.progressWire())));
    expect(guest.level.tiles[stove.index].item!.cook).toBeCloseTo(0.5, 1);
  });

  test('the guest sees the combo and the last serve', () => {
    const k = new Kitchen('first-shift');
    const { game: guest } = newGame('first-shift');
    const serve = () => {
      k.chopped('tomato');
      k.grab(k.freeCounter());
      const spot = k.level.tiles.find((t) => t.item?.kind === 'ingredient' && t.item.chopped)!;
      k.grab(k.tile('plates'));
      k.grab(spot);
      k.serve('slices');
    };
    serve();
    k.wait(2);
    serve();
    k.wait(1);
    serve();
    expect(k.game.combo).toBe(3);
    sendTo(k.game, guest);
    expect(guest.combo).toBe(3);
    expect(guest.comboLeft).toBeCloseTo(k.game.comboLeft, 1);
    expect(guest.bestCombo).toBe(3);
    expect(guest.score).toBe(k.game.score);
    expect(guest.lastServe).toEqual(k.game.lastServe);
    // The guest counts the combo clock down by itself between messages; the host says when it breaks.
    guest.coast(2);
    expect(guest.comboLeft).toBeCloseTo(k.game.comboLeft - 2, 1);
    k.wait(9);
    sendTo(k.game, guest);
    expect(guest.combo).toBe(0);
  });

  test('the guest sees the same Training hint', () => {
    const k = new Kitchen('training', ['kb1']);
    const { game: guest } = newGame('training');
    k.wait(0.1);
    sendTo(k.game, guest);
    expect(guest.guide?.step).toBe('move');
    k.grab(k.crate('tomato'));
    k.wait(0.1);
    sendTo(k.game, guest);
    expect(guest.guide).toEqual(k.game.guide);
    expect(guest.guide?.step).toBe('board');
  });

  test('messages stay small', () => {
    const k = new Kitchen('nonna');
    for (let n = 0; n < 4; n++) {
      k.chopped('tomato');
      k.grab(k.freeCounter());
    }
    expect(JSON.stringify(k.game.exportWorld()).length).toBeLessThan(2500);
    expect(JSON.stringify(k.game.progressWire()).length).toBeLessThan(200);
  });
});
