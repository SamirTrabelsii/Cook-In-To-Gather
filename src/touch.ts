import type { ControlState, VirtualPad } from './input';

type Btn = 'grab' | 'use' | 'dash' | 'swap' | 'ping';
const RADIUS = 56;

/** Keep receiving a finger's moves even when it slides off the element. */
function capture(el: HTMLElement, id: number): void {
  try {
    el.setPointerCapture(id);
  } catch {
    // The pointer is already gone (or synthetic): nothing to capture.
  }
}

/**
 * On-screen controls for phones and tablets: a floating stick on the left half
 * of the screen (it appears where the thumb lands) and four buttons on the right.
 */
export class TouchPad implements VirtualPad {
  readonly root: HTMLElement;
  /** True once the screen has been touched: from then on the controls show during play. */
  used = false;
  private base: HTMLElement;
  private knob: HTMLElement;
  private x = 0;
  private y = 0;
  private stickId = -1;
  private ox = 0;
  private oy = 0;
  private held = new Map<number, Btn>();
  private edges = new Set<Btn>();
  private btns: Record<Btn, HTMLElement>;

  constructor(
    parent: HTMLElement,
    private onActivity: () => void,
    onPause: () => void,
  ) {
    const root = document.createElement('div');
    root.className = 'touch hidden';
    root.innerHTML = `
      <div class="stickzone"></div>
      <div class="stickbase hidden"><div class="knob"></div></div>
      <div class="tbtns">
        <button data-b="swap" class="small">Swap</button>
        <button data-b="dash">Dash</button>
        <button data-b="use">Chop<small>hold</small></button>
        <button data-b="grab" class="main">Grab</button>
      </div>
      <button class="tpause" aria-label="Pause">II</button>
      <button class="tping" data-b="ping" aria-label="Ping">❗</button>`;
    parent.appendChild(root);
    this.root = root;
    this.base = root.querySelector('.stickbase')!;
    this.knob = root.querySelector('.knob')!;
    this.btns = {} as Record<Btn, HTMLElement>;
    root.querySelectorAll<HTMLElement>('[data-b]').forEach((b) => (this.btns[b.dataset.b as Btn] = b));

    root.querySelector('.tpause')!.addEventListener('click', onPause);
    const zone = root.querySelector<HTMLElement>('.stickzone')!;
    zone.addEventListener('pointerdown', (e) => {
      if (this.stickId >= 0) return;
      e.preventDefault();
      capture(zone, e.pointerId);
      this.stickId = e.pointerId;
      this.ox = e.clientX;
      this.oy = e.clientY;
      this.base.style.left = `${e.clientX}px`;
      this.base.style.top = `${e.clientY}px`;
      this.base.classList.remove('hidden');
      this.setStick(0, 0);
      this.onActivity();
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.stickId) return;
      this.setStick(e.clientX - this.ox, e.clientY - this.oy);
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.stickId) return;
      this.stickId = -1;
      this.setStick(0, 0);
      this.base.classList.add('hidden');
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);

    for (const [name, el] of Object.entries(this.btns) as [Btn, HTMLElement][]) {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        capture(el, e.pointerId);
        this.held.set(e.pointerId, name);
        this.edges.add(name);
        el.classList.add('down');
        navigator.vibrate?.(8);
        this.onActivity();
      });
      const up = (e: PointerEvent) => {
        if (this.held.get(e.pointerId) !== name) return;
        this.held.delete(e.pointerId);
        el.classList.remove('down');
      };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
    }

    addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') this.used = true;
    });
  }

  /** Shown only during play on touch devices, so the menus stay tappable. */
  setVisible(on: boolean, swap: boolean): void {
    this.root.classList.toggle('hidden', !on);
    this.btns.swap.classList.toggle('hidden', !swap);
    if (!on) {
      this.stickId = -1;
      this.setStick(0, 0);
      this.held.clear();
      this.base.classList.add('hidden');
    }
  }

  read(out: ControlState): void {
    out.mx = this.x;
    out.mz = this.y;
    out.grab = this.edges.has('grab');
    out.dash = this.edges.has('dash');
    out.swap = this.edges.has('swap');
    out.ping = this.edges.has('ping');
    out.use = [...this.held.values()].includes('use');
  }

  consumeEdges(): void {
    this.edges.clear();
  }

  tapped(btn: 'use'): boolean {
    return this.edges.has(btn);
  }

  /** The Chop button says how to use it: hold, or tap again and again. */
  setChopStyle(tap: boolean): void {
    const small = this.btns.use.querySelector('small');
    if (small) small.textContent = tap ? 'tap tap' : 'hold';
  }

  private setStick(dx: number, dy: number): void {
    const d = Math.hypot(dx, dy);
    const k = d > RADIUS ? RADIUS / d : 1;
    dx *= k;
    dy *= k;
    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
    // Small dead zone, then full speed quickly: thumbs don't travel far.
    const len = Math.hypot(dx, dy);
    const m = len / RADIUS;
    const speed = m < 0.15 ? 0 : Math.min(1, (m - 0.15) / 0.6);
    this.x = len > 0 ? (dx / len) * speed : 0;
    this.y = len > 0 ? (dy / len) * speed : 0;
  }
}
