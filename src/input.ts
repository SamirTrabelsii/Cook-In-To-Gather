/** Local devices, plus `r<peer>.<device>` for a guest's device seen from the host. */
export type DeviceId = 'kb1' | 'kb2' | 'touch' | `pad${number}` | `r${number}.${string}`;

/** What one player wants this tick. `grab`, `dash` and `swap` are presses, `use` is held. */
export interface ControlState {
  mx: number;
  mz: number;
  grab: boolean;
  use: boolean;
  dash: boolean;
  swap: boolean;
  /** Quick callout: put an icon over what the cook faces. */
  ping: boolean;
}

/** Something that can act as a player device (the on-screen touch controls). */
export interface VirtualPad {
  read(out: ControlState): void;
  consumeEdges(): void;
  /** True if that button was pressed since the last tick (for tap-to-chop). */
  tapped?(btn: 'use'): boolean;
}

export interface KeyMap {
  up: string[];
  down: string[];
  left: string[];
  right: string[];
  grab: string[];
  use: string[];
  dash: string[];
  swap: string[];
  ping: string[];
}
export type KeyAction = keyof KeyMap;
export type Keyboard = 'kb1' | 'kb2';
/** The actions keyboard players can remap in Settings (swap keeps its key). */
export const REMAP_ACTIONS: KeyAction[] = ['up', 'down', 'left', 'right', 'grab', 'use', 'dash', 'ping'];

// Two players can share one keyboard. Key codes are physical positions,
// so the layout works on AZERTY and QWERTY alike. These are the defaults; players can remap them.
export const KEYMAPS: Readonly<Record<Keyboard, Readonly<KeyMap>>> = {
  kb1: { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], grab: ['KeyE'], use: ['KeyQ'], dash: ['ShiftLeft'], swap: ['KeyR'], ping: ['KeyF'] },
  kb2: {
    up: ['KeyI', 'ArrowUp'],
    down: ['KeyK', 'ArrowDown'],
    left: ['KeyJ', 'ArrowLeft'],
    right: ['KeyL', 'ArrowRight'],
    grab: ['KeyO', 'Enter'],
    use: ['KeyU', 'ShiftRight'],
    dash: ['KeyH', 'ControlRight'],
    swap: ['KeyY'],
    ping: ['KeyM'],
  },
};

/** A fresh, editable copy of the default keys. */
export function defaultKeys(): Record<Keyboard, KeyMap> {
  const copy = (m: Readonly<KeyMap>) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, [...v]])) as unknown as KeyMap;
  return { kb1: copy(KEYMAPS.kb1), kb2: copy(KEYMAPS.kb2) };
}

const KEY_NAMES: Record<string, string> = {
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  ShiftLeft: 'Left Shift',
  ShiftRight: 'Right Shift',
  ControlLeft: 'Left Ctrl',
  ControlRight: 'Right Ctrl',
  AltLeft: 'Left Alt',
  AltRight: 'Right Alt',
  Space: 'Space',
  Enter: 'Enter',
  Backspace: 'Backspace',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backslash: '\\',
  BracketLeft: '[',
  BracketRight: ']',
  Minus: '-',
  Equal: '=',
  Backquote: '`',
};
/** A readable name for a physical key code ("KeyE" → "E", "ShiftLeft" → "Left Shift"). */
export function keyName(code: string): string {
  if (KEY_NAMES[code]) return KEY_NAMES[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Numpad/.test(code)) return 'Num ' + code.slice(6);
  return code;
}
/** Keys a player can't take: Escape pauses and Tab moves between menu buttons. */
export const RESERVED_KEYS = new Set(['Escape', 'Tab']);

// "Standard" gamepad mapping: A/Cross, B/Circle, X/Square, D-pad.
const PAD = { grab: 0, dash: 1, use: 2, swap: 3, ping: 5, up: 12, down: 13, left: 14, right: 15 };
const DEAD_ZONE = 0.22;
/** Tap-to-chop: one tap chops for this many 1/60 s ticks (a quarter of a second; about 6 taps per veg). */
export const TAP_TICKS = 15;
const NONE: readonly never[] = [];

export class Input {
  private held = new Set<string>();
  private edges = new Set<string>();
  private pads: (Gamepad | null)[] = [];
  private padHeld: boolean[][] = [];
  private padEdges: boolean[][] = [];
  private activity = new Set<DeviceId>();
  private commands: string[] = [];
  private maps: Record<Keyboard, KeyMap> = defaultKeys();
  private owner = new Map<string, Keyboard>();
  /** Tap-to-chop: ticks of chopping left from the last press, per device. */
  private bursts = new Map<DeviceId, number>();
  /** Chop style: false = hold the button, true = tap it repeatedly (each tap chops for a short burst). */
  chopTap = false;
  /** Settings is waiting for a key to assign: the next key press goes here instead of the game. */
  capture: ((code: string) => void) | null = null;
  /** On-screen touch controls, when the device has a touch screen. */
  touch: VirtualPad | null = null;

  /** onGesture runs inside real key/pointer handlers: the only place browsers let audio start. */
  constructor(onGesture: () => void) {
    this.setKeys(this.maps);
    addEventListener('keydown', (e) => {
      onGesture();
      if (this.capture) {
        e.preventDefault();
        const done = this.capture;
        this.capture = null;
        done(e.code);
        return;
      }
      if (e.target instanceof HTMLInputElement) return; // typing a room code
      const owner = this.owner.get(e.code);
      if (owner || e.code === 'Space' || e.code === 'Tab') e.preventDefault();
      if (e.repeat) return;
      this.held.add(e.code);
      this.edges.add(e.code);
      if (owner) this.activity.add(owner);
      else this.commands.push(e.code);
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => this.held.clear());
    addEventListener('pointerdown', onGesture);
  }

  /** Use these keyboard layouts (from Settings). */
  setKeys(maps: Record<Keyboard, KeyMap>): void {
    this.maps = maps;
    this.owner.clear();
    for (const dev of ['kb1', 'kb2'] as const) {
      for (const codes of Object.values(maps[dev])) for (const c of codes as string[]) this.owner.set(c, dev);
    }
    this.held.clear();
  }

  keys(dev: Keyboard): Readonly<KeyMap> {
    return this.maps[dev];
  }

  /** Read gamepads once per frame and latch new button presses. */
  poll(): void {
    this.pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (let p = 0; p < this.pads.length; p++) {
      const pad = this.pads[p];
      const prev = (this.padHeld[p] ??= []);
      const edges = (this.padEdges[p] ??= []);
      if (!pad || !pad.connected) {
        prev.length = 0;
        continue;
      }
      for (let b = 0; b < pad.buttons.length; b++) {
        const down = pad.buttons[b].pressed;
        if (down && !prev[b]) {
          edges[b] = true;
          this.activity.add(`pad${p}`);
        }
        prev[b] = down;
      }
    }
  }

  read(dev: DeviceId, out: ControlState): ControlState {
    out.mx = 0;
    out.mz = 0;
    out.grab = false;
    out.use = false;
    out.dash = false;
    out.swap = false;
    out.ping = false;
    let useTap = false;
    if (dev === 'touch') {
      this.touch?.read(out);
      useTap = !!this.touch?.tapped?.('use');
    } else if (dev === 'kb1' || dev === 'kb2') {
      const m = this.maps[dev];
      useTap = this.pressed(m.use);
      out.mx = (this.any(m.right) ? 1 : 0) - (this.any(m.left) ? 1 : 0);
      out.mz = (this.any(m.down) ? 1 : 0) - (this.any(m.up) ? 1 : 0);
      out.grab = this.pressed(m.grab);
      out.use = this.any(m.use);
      out.dash = this.pressed(m.dash);
      out.swap = this.pressed(m.swap);
      out.ping = this.pressed(m.ping);
    } else if (dev.startsWith('pad')) {
      const p = Number(dev.slice(3));
      const pad = this.pads[p];
      if (!pad) return out;
      let x = pad.axes[0] ?? 0;
      let y = pad.axes[1] ?? 0;
      const mag = Math.hypot(x, y);
      if (mag < DEAD_ZONE) {
        x = 0;
        y = 0;
      } else {
        const s = Math.min(1, (mag - DEAD_ZONE) / (1 - DEAD_ZONE)) / mag;
        x *= s;
        y *= s;
      }
      const b = pad.buttons;
      if (b[PAD.left]?.pressed) x = -1;
      if (b[PAD.right]?.pressed) x = 1;
      if (b[PAD.up]?.pressed) y = -1;
      if (b[PAD.down]?.pressed) y = 1;
      out.mx = x;
      out.mz = y;
      const e = this.padEdges[p] ?? [];
      out.grab = !!e[PAD.grab];
      out.dash = !!e[PAD.dash];
      out.swap = !!e[PAD.swap];
      out.ping = !!e[PAD.ping] || !!e[4];
      out.use = !!b[PAD.use]?.pressed;
      useTap = !!e[PAD.use];
    }
    if (this.chopTap) {
      // Tap style: each press chops for a short burst; tapping faster than that never beats holding.
      if (useTap) this.bursts.set(dev, TAP_TICKS);
      out.use = (this.bursts.get(dev) ?? 0) > 0;
    }
    const len = Math.hypot(out.mx, out.mz);
    if (len > 1) {
      out.mx /= len;
      out.mz /= len;
    }
    return out;
  }

  /** Call after each simulation tick so a press counts exactly once. */
  consumeEdges(): void {
    for (const [dev, n] of this.bursts) {
      if (n <= 1) this.bursts.delete(dev);
      else this.bursts.set(dev, n - 1);
    }
    this.edges.clear();
    for (const e of this.padEdges) if (e) e.length = 0;
    this.touch?.consumeEdges();
  }

  /** A device pressed something outside the normal key/button paths (touch controls). */
  addActivity(dev: DeviceId): void {
    this.activity.add(dev);
  }

  /** Devices that pressed one of their buttons since the last call (used for joining). */
  drainActivity(): readonly DeviceId[] {
    if (this.activity.size === 0) return NONE;
    const out = [...this.activity];
    this.activity.clear();
    return out;
  }

  /** Keys that don't belong to a player (test toggles). */
  drainCommands(): readonly string[] {
    if (this.commands.length === 0) return NONE;
    const out = this.commands;
    this.commands = [];
    return out;
  }

  padName(dev: DeviceId): string {
    const p = Number(dev.slice(3));
    const id = this.pads[p]?.id ?? '';
    const short = id.split('(')[0].trim().slice(0, 22);
    return `Controller ${p + 1}${short ? ' · ' + short : ''}`;
  }

  private any(codes: string[]): boolean {
    for (const c of codes) if (this.held.has(c)) return true;
    return false;
  }
  private pressed(codes: string[]): boolean {
    for (const c of codes) if (this.edges.has(c)) return true;
    return false;
  }
}
