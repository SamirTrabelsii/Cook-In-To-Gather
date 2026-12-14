import { describe, expect, test } from 'vitest';
import { onBoard as choppable } from '../src/ingredients';
import { CHAPTERS, LEVELS, RECIPES } from '../src/levels';
import type { Tile } from '../src/types';
import { Kitchen } from './harness';

describe.each(LEVELS.map((l) => [l.id]))('kitchen %s', (id) => {
  const k = new Kitchen(id);
  const def = k.game.def;
  const L = k.level;

  test('is a 14 × 9 grid in a known chapter, with rising star scores', () => {
    expect(def.layout).toHaveLength(9);
    for (const row of def.layout) expect(row).toHaveLength(14);
    expect(CHAPTERS.map((c) => c.id)).toContain(def.chapter);
    expect(def.stars[0]).toBeLessThan(def.stars[1]);
    expect(def.stars[1]).toBeLessThan(def.stars[2]);
  });

  test('every station can be reached from some cook spawn', () => {
    // Split kitchens have rooms the cooks can't walk between, so search from every spawn.
    const starts = L.spawns.map(([x, z]) => L.tiles.find((t) => !t.solid && Math.abs(t.x - x) < 0.01 && Math.abs(t.z - z) < 0.01)!);
    for (const s of starts) expect(s).toBeTruthy();
    const seen = new Set(starts.map((s) => s.index));
    const queue: Tile[] = [...starts];
    const next = (t: Tile) =>
      [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].map(([di, dj]) => L.tile(t.i + di, t.j + dj)).filter((u): u is Tile => !!u);
    while (queue.length) for (const u of next(queue.shift()!)) if (!u.solid && !seen.has(u.index)) seen.add(u.index), queue.push(u);
    for (const [x, z] of L.spawns) expect(L.tiles.some((t) => seen.has(t.index) && Math.abs(t.x - x) < 0.01 && Math.abs(t.z - z) < 0.01)).toBe(true);
    // Belts may run through a wall; only where food gets on and off must be reachable.
    const stuck = L.tiles.filter((t) => t.solid && t.kind !== 'counter' && t.kind !== 'belt' && !next(t).some((u) => seen.has(u.index)));
    const reach = (t: Tile) => next(t).some((u) => seen.has(u.index));
    for (const b of L.beltTiles) {
      const fed = L.beltTiles.some((o) => o.next === b);
      if (!fed) expect(reach(b), `belt start @${b.i},${b.j}`).toBe(true);
      if (!b.next || b.next.kind !== 'belt') expect(reach(b.next ?? b), `belt end @${b.i},${b.j}`).toBe(true);
    }
    expect(stuck.map((t) => `${t.kind}@${t.i},${t.j}`)).toEqual([]);
    for (const t of [...L.canTiles, ...L.potTiles]) expect(next(t).some((u) => seen.has(u.index))).toBe(true);
  });

  test('every dish on the menu can be made here', () => {
    const has = (kind: Tile['kind']) => L.tiles.some((t) => t.kind === kind);
    const sources = new Set(L.tiles.filter((t) => (t.kind === 'crate' || t.kind === 'seeds') && t.ingredient).map((t) => t.ingredient));
    if (has('seeds')) {
      expect(has('planter')).toBe(true);
      expect(L.canTiles.length + (def.weather ? 0 : 0)).toBeGreaterThan(0);
    }
    for (const id of def.recipes) {
      const r = RECIPES[id];
      expect(r, id).toBeTruthy();
      for (const part of r.parts) expect(sources.has(part), `${id} needs ${part}`).toBe(true);
      if (r.parts.some(choppable)) expect(has('board')).toBe(true);
      if (r.kind === 'soup' || r.kind === 'bowl' || r.kind === 'sushi') expect(L.potTiles.length, `${id} needs a pot`).toBeGreaterThan(0);
      if (r.kind === 'bowl') expect(sources.has(r.base!), `${id} needs ${r.base}`).toBe(true);
      if (r.kind === 'sushi') {
        expect(has('mat'), `${id} needs a sushi mat`).toBe(true);
        expect(sources.has('nori') && sources.has('rice'), `${id} needs nori and rice`).toBe(true);
      } else if (r.kind === 'pizza') {
        expect(has('oven')).toBe(true);
        expect(sources.has('dough')).toBe(true);
      } else expect(has('plates'), `${id} needs plates`).toBe(true);
    }
    if (def.dirtyPlates) {
      expect(has('return')).toBe(true);
      expect(has('sink')).toBe(true);
    }
    expect(has('serve')).toBe(true);
  });

  test('two minutes with bots run without errors', () => {
    const b = new Kitchen(id, ['kb1'], { weather: true });
    b.game.setBots(true);
    expect(() => b.run(120)).not.toThrow();
  });
});

describe('ingredient table', () => {
  test('layout letters never clash, and every ingredient has a source letter or is unused', async () => {
    const { ING, INGREDIENT_LIST } = await import('../src/ingredients');
    const letters = INGREDIENT_LIST.flatMap((i) => [ING[i].crate, ING[i].seeds]).filter(Boolean);
    expect(new Set(letters).size).toBe(letters.length);
    const used = new Set(LEVELS.flatMap((l) => l.recipes.flatMap((r) => RECIPES[r].parts)));
    for (const i of used) expect(ING[i].crate ?? ING[i].seeds, `${i} has no crate or seeds`).toBeTruthy();
  });

  test('every recipe uses its ingredients in ways the table allows', async () => {
    const { canUse, ING } = await import('../src/ingredients');
    for (const r of Object.values(RECIPES)) {
      if (r.kind === 'salad') for (const p of r.parts) expect(canUse(p, 'salad'), `${r.id}: ${p} in a salad`).toBe(true);
      if (r.kind === 'soup') expect(canUse(r.parts[0], 'pot'), r.id).toBe(true);
      if (r.kind === 'pizza') for (const p of r.parts) expect(canUse(p, 'pizza'), `${r.id}: ${p} on pizza`).toBe(true);
      if (r.kind === 'bowl') {
        expect(ING[r.base!].bowl, `${r.id}: ${r.base} makes a bowl`).toBeTruthy();
        for (const p of r.parts) expect(canUse(p, ING[r.base!].bowl!), `${r.id}: ${p} on ${r.base}`).toBe(true);
      }
      if (r.kind === 'sushi') for (const p of r.parts) expect(canUse(p, 'sushi'), `${r.id}: ${p} in sushi`).toBe(true);
      expect(r.parts.length, `${r.id} has parts`).toBeGreaterThan(0);
      expect([...r.parts].sort(), `${r.id} parts must be sorted`).toEqual(r.parts);
      for (const p of r.parts) expect(ING[p]).toBeTruthy();
    }
  });
});
