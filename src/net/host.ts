import type { Game } from '../game';
import type { ControlState, DeviceId } from '../input';
import { PeerLink, type NetOptions } from './peer';
import { FLAG_DASH, FLAG_GRAB, FLAG_PING, FLAG_SWAP, FLAG_USE, r2, r3, type FxWire, type InputWire, type SnapMsg } from './protocol';
import { SignalClient } from './signal';

interface RemoteInput {
  queue: InputWire[];
  lastSeq: number;
  /** Last input seq the simulation has applied: sent back so the guest can reconcile. */
  ack: number;
  mx: number;
  mz: number;
  use: boolean;
}

const MAX_QUEUE = 4;
const DEVICE_RE = /^(kb[12]|pad\d|touch)$/;

/**
 * The host runs the only real copy of the game. Guests send inputs; the host
 * applies them one per tick and sends back what happened.
 */
export class NetHost {
  code = '';
  error = '';
  readonly peers = new Map<number, PeerLink>();
  private remotes = new Map<string, RemoteInput>();
  private joins: DeviceId[] = [];
  private leaves: number[] = [];
  private fx: FxWire[] = [];
  private tick = 0;
  private sentVersion = -1;
  private worldAt = 0;
  private sig: SignalClient;

  constructor(
    url: string,
    private opts: NetOptions,
  ) {
    this.sig = new SignalClient(
      url,
      (m) => this.onSignal(m),
      () => {
        if (!this.code) this.error = 'Could not reach the lobby server';
      },
    );
    this.sig.send({ t: 'host' });
  }

  get online(): number {
    let n = 0;
    for (const p of this.peers.values()) if (p.open) n++;
    return n;
  }

  get rtts(): number[] {
    return [...this.peers.values()].filter((p) => p.open).map((p) => Math.round(p.rtt));
  }

  /** Called by Game.step for every cook controlled by a guest's device. */
  read(dev: DeviceId, out: ControlState): ControlState {
    const r = this.remotes.get(dev);
    out.grab = out.dash = out.swap = out.ping = false;
    if (!r) {
      out.mx = out.mz = 0;
      out.use = false;
      return out;
    }
    let e = r.queue.shift();
    let presses = e ? e[3] : 0;
    // If inputs piled up (a burst after a hiccup), catch up but keep every press.
    while (r.queue.length > MAX_QUEUE) {
      e = r.queue.shift()!;
      presses |= e[3];
    }
    if (e) {
      r.mx = e[1];
      r.mz = e[2];
      r.use = (e[3] & FLAG_USE) !== 0;
      r.ack = e[0];
    }
    // No new input this tick: keep walking the way the player was walking.
    out.mx = r.mx;
    out.mz = r.mz;
    out.use = r.use;
    out.grab = (presses & FLAG_GRAB) !== 0;
    out.dash = (presses & FLAG_DASH) !== 0;
    out.swap = (presses & FLAG_SWAP) !== 0;
    out.ping = (presses & FLAG_PING) !== 0;
    return out;
  }

  /** Guest devices that pressed something: the main loop joins them like local devices. */
  drainJoins(): DeviceId[] {
    const j = this.joins;
    this.joins = [];
    return j;
  }

  /** Guests who disconnected since the last call. */
  drainLeaves(): number[] {
    const l = this.leaves;
    this.leaves = [];
    return l;
  }

  queueFx(e: FxWire): void {
    if (this.peers.size) this.fx.push(e);
  }

  /** After each simulation tick: effects every tick, world when it changed, positions 30×/s. */
  afterStep(game: Game, now: number): void {
    this.tick++;
    if (this.online === 0) {
      this.fx.length = 0;
      return;
    }
    if (this.fx.length) {
      this.broadcast({ t: 'fx', e: this.fx }, true);
      this.fx = [];
    }
    if (game.version !== this.sentVersion || now - this.worldAt > 2000) {
      this.sentVersion = game.version;
      this.worldAt = now;
      this.broadcast(game.exportWorld(), true);
    }
    if (this.tick % 2 === 0) this.broadcast(this.snapshot(game), false);
  }

  private snapshot(game: Game): SnapMsg {
    return {
      t: 's',
      k: this.tick,
      lv: game.levelIndex,
      c: game.cooks.map((c) => [
        r3(c.x),
        r3(c.z),
        r2(c.vx),
        r2(c.vz),
        r3(c.dirX),
        r3(c.dirZ),
        r3(c.dashT),
        r3(c.dashCd),
        r2(c.moving),
        c.chopping ? 1 : 0,
        c.control === 'bot' ? -1 : (this.remotes.get(c.control)?.ack ?? -1),
      ]),
      b: game.progressWire(),
    };
  }

  private broadcast(m: unknown, sure: boolean): void {
    for (const p of this.peers.values()) {
      if (!p.open) continue;
      if (sure) p.sendSure(m);
      else p.sendFast(m);
    }
  }

  private onSignal(m: { t: string; [k: string]: unknown }): void {
    switch (m.t) {
      case 'room':
        this.code = String(m.code);
        break;
      case 'peer': {
        const id = Number(m.id);
        const link = new PeerLink(id, (data) => this.sig.send({ t: 'signal', to: id, data }), this.opts);
        link.onMessage = (msg) => this.onPeer(id, msg);
        link.onOpen = () => (this.sentVersion = -1); // send the whole world right away
        link.onClose = () => this.drop(id);
        this.peers.set(id, link);
        void link.offer();
        break;
      }
      case 'signal':
        void this.peers.get(Number(m.from))?.signal(m.data as never);
        break;
      case 'left':
        this.drop(Number(m.id));
        break;
      case 'error':
        this.error = String(m.reason);
        break;
    }
  }

  private drop(id: number): void {
    const link = this.peers.get(id);
    if (!link) return;
    this.peers.delete(id);
    link.close();
    this.leaves.push(id);
    for (const k of [...this.remotes.keys()]) if (k.startsWith(`r${id}.`)) this.remotes.delete(k);
  }

  private onPeer(id: number, m: { t: string; [k: string]: unknown }): void {
    if (m.t === 'join') {
      const dev = String(m.dev);
      if (DEVICE_RE.test(dev)) this.joins.push(`r${id}.${dev}`);
      return;
    }
    if (m.t !== 'in' || typeof m.d !== 'object' || !m.d) return;
    for (const [dev, list] of Object.entries(m.d as Record<string, InputWire[]>)) {
      if (!DEVICE_RE.test(dev) || !Array.isArray(list)) continue;
      const key = `r${id}.${dev}`;
      let r = this.remotes.get(key);
      if (!r) {
        r = { queue: [], lastSeq: -1, ack: -1, mx: 0, mz: 0, use: false };
        this.remotes.set(key, r);
      }
      for (const e of list) {
        if (!Array.isArray(e) || e.length !== 4 || !(e[0] > r.lastSeq)) continue;
        const mx = Math.max(-1, Math.min(1, Number(e[1]) || 0));
        const mz = Math.max(-1, Math.min(1, Number(e[2]) || 0));
        r.queue.push([e[0], mx, mz, Number(e[3]) | 0]);
        r.lastSeq = e[0];
      }
    }
  }
}
