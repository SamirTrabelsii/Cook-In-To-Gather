import { defaultKeys, RESERVED_KEYS, type KeyMap, type Keyboard } from './input';
import { LEVELS, starsFor } from './levels';

export type Quality = 'high' | 'medium' | 'low';
export type ChopStyle = 'hold' | 'tap';

export interface Settings {
  master: number;
  music: number;
  sfx: number;
  quality: Quality;
  /** Show the performance panel and test buttons. */
  perf: boolean;
  /** Colour-blind help: a shape for each player (circle, square, triangle, star) and word labels on tickets. */
  colorHelp: boolean;
  /** Relaxed mode: rounds last 50% longer; their stars and best scores are kept apart. */
  relaxed: boolean;
  /** Chop and wash by holding the button, or by tapping it again and again. */
  chop: ChopStyle;
  /** Keyboard players' keys (remapped in Settings). */
  keys: Record<Keyboard, KeyMap>;
}

const SETTINGS_KEY = 'sprout-kitchen.settings';
const PROGRESS_KEY = 'sprout-kitchen.progress';
/** Relaxed rounds keep their own best scores, under this prefix in the same progress save. */
export const RELAXED_PREFIX = 'relaxed:';
const touchFirst = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
/** Phones and tablets start on medium graphics to save battery. Every newer setting has a default, so old saves still load. */
const DEFAULTS: Omit<Settings, 'keys'> = {
  master: 0.8,
  music: 0.5,
  sfx: 0.9,
  quality: touchFirst ? 'medium' : 'high',
  perf: false,
  colorHelp: false,
  relaxed: false,
  chop: 'hold',
};

function read<T>(key: string): Partial<T> {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}
function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or storage full: progress just isn't kept.
  }
}

const clamp01 = (n: unknown, d: number) => (typeof n === 'number' && n >= 0 && n <= 1 ? n : d);

/** Saved keys, checked one by one; anything missing or odd falls back to the default key. */
function loadKeys(saved: unknown): Record<Keyboard, KeyMap> {
  const keys = defaultKeys();
  if (!saved || typeof saved !== 'object') return keys;
  for (const dev of ['kb1', 'kb2'] as const) {
    const m = (saved as Record<string, unknown>)[dev];
    if (!m || typeof m !== 'object') continue;
    for (const action of Object.keys(keys[dev]) as (keyof KeyMap)[]) {
      const v = (m as Record<string, unknown>)[action];
      if (Array.isArray(v) && v.length > 0 && v.every((c) => typeof c === 'string' && c.length > 0 && !RESERVED_KEYS.has(c))) keys[dev][action] = [...v];
    }
  }
  return keys;
}

export function loadSettings(): Settings {
  const s = read<Settings>(SETTINGS_KEY);
  return {
    master: clamp01(s.master, DEFAULTS.master),
    music: clamp01(s.music, DEFAULTS.music),
    sfx: clamp01(s.sfx, DEFAULTS.sfx),
    quality: s.quality === 'high' || s.quality === 'medium' || s.quality === 'low' ? s.quality : DEFAULTS.quality,
    perf: s.perf === true,
    colorHelp: s.colorHelp === true,
    relaxed: s.relaxed === true,
    chop: s.chop === 'tap' ? 'tap' : 'hold',
    keys: loadKeys(s.keys),
  };
}
export function saveSettings(s: Settings): void {
  write(SETTINGS_KEY, s);
}

/** Best score per kitchen, kept in this browser. Relaxed rounds are saved apart, under "relaxed:<kitchen>". */
export class Progress {
  best: Record<string, number> = {};
  last = 0;

  constructor() {
    const p = read<{ best: Record<string, number>; last: number }>(PROGRESS_KEY);
    if (p.best && typeof p.best === 'object') {
      for (const [k, v] of Object.entries(p.best)) if (typeof v === 'number') this.best[k] = v;
    }
    if (typeof p.last === 'number') this.last = Math.max(0, Math.min(LEVELS.length - 1, p.last));
  }

  /** Best score in a kitchen, normal or relaxed. */
  bestOf(index: number, relaxed = false): number {
    return this.best[(relaxed ? RELAXED_PREFIX : '') + LEVELS[index].id] ?? 0;
  }

  stars(index: number, relaxed = false): number {
    return starsFor(LEVELS[index], this.bestOf(index, relaxed));
  }

  /** Training and the first kitchen are always open; each later one needs a star in the one before (normal or relaxed). */
  unlocked(index: number): boolean {
    return index <= 1 || this.stars(index - 1) >= 1 || this.stars(index - 1, true) >= 1;
  }

  /** Returns true for a new best score (relaxed rounds compare with relaxed bests only). */
  record(index: number, score: number, relaxed = false): boolean {
    const id = (relaxed ? RELAXED_PREFIX : '') + LEVELS[index].id;
    const better = score > (this.best[id] ?? 0);
    if (better) this.best[id] = score;
    this.last = index;
    this.save();
    return better;
  }

  setLast(index: number): void {
    this.last = index;
    this.save();
  }

  private save(): void {
    write(PROGRESS_KEY, { best: this.best, last: this.last });
  }
}
