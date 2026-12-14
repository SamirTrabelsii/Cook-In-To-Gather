import { LEVELS, starsFor } from './levels';

export type Quality = 'high' | 'medium' | 'low';

export interface Settings {
  master: number;
  music: number;
  sfx: number;
  quality: Quality;
  /** Show the performance panel and test buttons. */
  perf: boolean;
}

const SETTINGS_KEY = 'sprout-kitchen.settings';
const PROGRESS_KEY = 'sprout-kitchen.progress';
const touchFirst = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
/** Phones and tablets start on medium graphics to save battery. */
const DEFAULTS: Settings = { master: 0.8, music: 0.5, sfx: 0.9, quality: touchFirst ? 'medium' : 'high', perf: false };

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

export function loadSettings(): Settings {
  const s = read<Settings>(SETTINGS_KEY);
  return {
    master: clamp01(s.master, DEFAULTS.master),
    music: clamp01(s.music, DEFAULTS.music),
    sfx: clamp01(s.sfx, DEFAULTS.sfx),
    quality: s.quality === 'high' || s.quality === 'medium' || s.quality === 'low' ? s.quality : DEFAULTS.quality,
    perf: s.perf === true,
  };
}
export function saveSettings(s: Settings): void {
  write(SETTINGS_KEY, s);
}

/** Best score per kitchen, kept in this browser. */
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

  stars(index: number): number {
    const def = LEVELS[index];
    return starsFor(def, this.best[def.id] ?? 0);
  }

  /** Training and the first kitchen are always open; each later one needs a star in the one before. */
  unlocked(index: number): boolean {
    return index <= 1 || this.stars(index - 1) >= 1;
  }

  /** Returns true for a new best score. */
  record(index: number, score: number): boolean {
    const id = LEVELS[index].id;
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
