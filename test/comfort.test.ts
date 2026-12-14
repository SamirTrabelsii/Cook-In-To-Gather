import { beforeEach, describe, expect, test } from 'vitest';
import { RELAXED_TIME } from '../src/game';
import { Input, KEYMAPS, keyName, TAP_TICKS, type ControlState } from '../src/input';
import { LEVELS } from '../src/levels';
import { loadSettings, Progress, RELAXED_PREFIX } from '../src/progress';
import { Kitchen, newGame } from './harness';

// A tiny browser stand-in: localStorage and window key events.
const store = new Map<string, string>();
const listeners = new Map<string, ((e: unknown) => void)[]>();
Object.assign(globalThis, {
  HTMLInputElement: class {},
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) },
  addEventListener: (type: string, fn: (e: unknown) => void) => listeners.set(type, [...(listeners.get(type) ?? []), fn]),
});
const press = (code: string, type = 'keydown') => listeners.get(type)?.forEach((fn) => fn({ code, repeat: false, target: null, preventDefault() {} }));
const blank = (): ControlState => ({ mx: 0, mz: 0, grab: false, use: false, dash: false, swap: false, ping: false });

beforeEach(() => {
  store.clear();
  listeners.clear();
});

describe('settings', () => {
  test('an old save without the new settings still loads, with the defaults', () => {
    store.set('sprout-kitchen.settings', JSON.stringify({ master: 0.3, music: 0.2, sfx: 0.4, quality: 'low', perf: true }));
    const s = loadSettings();
    expect(s).toMatchObject({ master: 0.3, music: 0.2, sfx: 0.4, quality: 'low', perf: true, colorHelp: false, relaxed: false, chop: 'hold' });
    expect(s.keys.kb1).toEqual(KEYMAPS.kb1);
    expect(s.keys.kb2).toEqual(KEYMAPS.kb2);
  });

  test('saved keys load; broken or reserved ones fall back to the default', () => {
    store.set('sprout-kitchen.settings', JSON.stringify({ keys: { kb1: { grab: ['KeyG'], use: [], dash: ['Escape'], ping: 5 } }, chop: 'tap', colorHelp: true, relaxed: true }));
    const s = loadSettings();
    expect(s.keys.kb1.grab).toEqual(['KeyG']);
    expect(s.keys.kb1.use).toEqual(KEYMAPS.kb1.use);
    expect(s.keys.kb1.dash).toEqual(KEYMAPS.kb1.dash);
    expect(s.keys.kb1.ping).toEqual(KEYMAPS.kb1.ping);
    expect([s.chop, s.colorHelp, s.relaxed]).toEqual(['tap', true, true]);
  });

  test('key names read well', () => {
    expect(['KeyE', 'ShiftLeft', 'ArrowUp', 'Digit3', 'ControlRight'].map(keyName)).toEqual(['E', 'Left Shift', '↑', '3', 'Right Ctrl']);
  });
});

describe('relaxed mode', () => {
  test('the round lasts 50% longer, and guests are told', () => {
    const k = new Kitchen('first-shift');
    const normal = k.game.timeLeft;
    k.game.relaxed = true;
    k.game.start();
    expect(k.game.timeLeft).toBe(normal * RELAXED_TIME);
    const { game: guest } = newGame('first-shift');
    guest.importWorld(JSON.parse(JSON.stringify(k.game.exportWorld())));
    expect(guest.relaxed).toBe(true);
  });

  test('relaxed best scores are kept apart, and a relaxed star still opens the next kitchen', () => {
    const p = new Progress();
    const first = LEVELS.findIndex((l) => l.id === 'first-shift');
    const oneStar = LEVELS[first].stars[0];
    expect(p.unlocked(first + 1)).toBe(false);
    expect(p.record(first, oneStar, true)).toBe(true);
    expect(p.bestOf(first)).toBe(0);
    expect(p.bestOf(first, true)).toBe(oneStar);
    expect(p.stars(first)).toBe(0);
    expect(p.stars(first, true)).toBe(1);
    expect(p.unlocked(first + 1)).toBe(true);
    // Saved in the same progress key, under its own name, so old saves are untouched.
    const saved = JSON.parse(store.get('sprout-kitchen.progress')!);
    expect(saved.best).toEqual({ [RELAXED_PREFIX + 'first-shift']: oneStar });
    expect(new Progress().bestOf(first, true)).toBe(oneStar);
  });
});

describe('keyboard and chop style', () => {
  test('remapped keys drive the cook', () => {
    const input = new Input(() => {});
    const keys = { kb1: { ...KEYMAPS.kb1, grab: ['KeyG'] }, kb2: { ...KEYMAPS.kb2 } };
    input.setKeys(keys);
    press('KeyE');
    expect(input.read('kb1', blank()).grab).toBe(false);
    input.consumeEdges();
    press('KeyG');
    expect(input.read('kb1', blank()).grab).toBe(true);
  });

  test('tap style: each press chops for a short burst, holding does nothing more', () => {
    const input = new Input(() => {});
    input.chopTap = true;
    press('KeyQ');
    let ticks = 0;
    for (let n = 0; n < 60; n++) {
      if (input.read('kb1', blank()).use) ticks++;
      input.consumeEdges();
    }
    expect(ticks).toBe(TAP_TICKS);
    // Hold style: chopping lasts as long as the key is down.
    press('KeyQ', 'keyup');
    input.chopTap = false;
    press('KeyQ');
    ticks = 0;
    for (let n = 0; n < 60; n++) {
      if (input.read('kb1', blank()).use) ticks++;
      input.consumeEdges();
    }
    expect(ticks).toBe(60);
  });

  test('the capture mode takes the next key for Settings, not for the game', () => {
    const input = new Input(() => {});
    let got = '';
    input.capture = (code) => (got = code);
    press('KeyE');
    expect(got).toBe('KeyE');
    expect(input.drainActivity()).toEqual([]);
  });
});
