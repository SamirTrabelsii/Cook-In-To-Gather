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
}

interface KeyMap {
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

// Two players can share one keyboard. Key codes are physical positions,
// so the layout works on AZERTY and QWERTY alike.
export const KEYMAPS: Record<'kb1' | 'kb2', KeyMap> = {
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

const OWNER = new Map<string, 'kb1' | 'kb2'>();
for (const dev of ['kb1', 'kb2'] as const) {
  for (const codes of Object.values(KEYMAPS[dev])) for (const c of codes) OWNER.set(c, dev);
}

// "Standard" gamepad mapping: A/Cross, B/Circle, X/Square, D-pad.
const PAD = { grab: 0, dash: 1, use: 2, swap: 3, ping: 5, up: 12, down: 13, left: 14, right: 15 };
const DEAD_ZONE = 0.22;
const NONE: readonly never[] = [];

export class Input {
  private held = new Set<string>();
  private edges = new Set<string>();
  private pads: (Gamepad | null)[] = [];
  private padHeld: boolean[][] = [];
  private padEdges: boolean[][] = [];
  private activity = new Set<DeviceId>();
  private commands: string[] = [];
  /** On-screen touch controls, when the device has a touch screen. */
  touch: VirtualPad | null = null;

  /** onGesture runs inside real key/pointer handlers: the only place browsers let audio start. */
  constructor(onGesture: () => void) {
    addEventListener('keydown', (e) => {
      onGesture();
      if (e.target instanceof HTMLInputElement) return; // typing a room code
      const owner = OWNER.get(e.code);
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
    if (dev === 'touch') {
      this.touch?.read(out);
    } else if (dev === 'kb1' || dev === 'kb2') {
      const m = KEYMAPS[dev];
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
