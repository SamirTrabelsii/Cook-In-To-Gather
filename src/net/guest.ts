import type { Sfx, SfxName } from '../audio';
import type { Cook } from '../cook';
import type { Game } from '../game';
import type { ControlState, DeviceId, Input } from '../input';
import type { Particles } from '../particles';
import { PeerLink, type NetOptions } from './peer';
import { FLAG_DASH, FLAG_GRAB, FLAG_PING, FLAG_SWAP, FLAG_USE, r2, type CookWire, type HostMsg, type InputWire } from './protocol';
import { SignalClient } from './signal';

const STEP = 1 / 60;
/** Other players are drawn this many host ticks in the past (100 ms), so there are always two snapshots to blend. */
const DELAY_TICKS = 6;
const SEND_HISTORY = 8;

interface Snap {
  k: number;
  c: CookWire[];
}
interface Sent {
  seq: number;
  dev: string;
  mx: number;
  mz: number;
  flags: number;
}

/**
 * A guest never decides anything. It shows the host's world, but moves its own
 * cooks immediately (prediction) and quietly corrects them when the host disagrees.
 */
export class NetGuest {
  status = 'Connecting to the lobby…';
  id = -1;
  connected = false;
  hostGone = false;
  link: PeerLink | null = null;
  snapsReceived = 0;
  corrections = 0;
  lastError = 0;
  private sig: SignalClient;
  private snaps: Snap[] = [];
  private renderK = -1;
  private lastK = -1;
  private seq = 0;
  private sent: Sent[] = [];
  private lastJoinAsk = new Map<string, number>();
  /** cook index → my local device */
  readonly mine = new Map<number, string>();
  private replayCtl: ControlState = { mx: 0, mz: 0, grab: false, use: false, dash: false, swap: false, ping: false };

  constructor(
    url: string,
    readonly code: string,
    private game: Game,
    private sfx: Sfx,
    private fx: Particles,
    private opts: NetOptions,
  ) {
    this.sig = new SignalClient(
      url,
      (m) => this.onSignal(m),
      () => {
        if (!this.connected && !this.hostGone) this.status = 'Could not reach the lobby server';
      },
    );
    this.sig.send({ t: 'join', code });
  }

  /** A local device pressed something: ask the host for a seat (or a restart). */
  requestJoin(dev: DeviceId): void {
    if (!this.connected || !this.link) return;
    const now = performance.now();
    if (now - (this.lastJoinAsk.get(dev) ?? -1e9) < 500) return;
    this.lastJoinAsk.set(dev, now);
    this.link.sendSure({ t: 'join', dev });
  }

  /** One 60 Hz tick: read my devices, move my cooks right away, send the inputs. */
  tick(input: Input): void {
    if (!this.connected || !this.link) return;
    this.seq++;
    const d: Record<string, InputWire[]> = {};
    for (const [k, dev] of this.mine) {
      const cook = this.game.cooks[k];
      const ctl = input.read(dev as DeviceId, cook.ctl);
      // Predict with exactly the rounded values the host will receive.
      ctl.mx = r2(ctl.mx);
      ctl.mz = r2(ctl.mz);
      const flags = (ctl.grab ? FLAG_GRAB : 0) | (ctl.dash ? FLAG_DASH : 0) | (ctl.use ? FLAG_USE : 0) | (ctl.swap ? FLAG_SWAP : 0) | (ctl.ping ? FLAG_PING : 0);
      this.sent.push({ seq: this.seq, dev, mx: ctl.mx, mz: ctl.mz, flags });
      if (this.game.state === 'playing') {
        this.predict(cook, ctl);
        cook.chopping = ctl.use && this.looksChoppable(cook);
      }
      d[dev] = this.sent
        .filter((s) => s.dev === dev)
        .slice(-SEND_HISTORY)
        .map((s) => [s.seq, s.mx, s.mz, s.flags]);
    }
    if (this.sent.length > 600) this.sent.splice(0, this.sent.length - 600);
    if (Object.keys(d).length) this.link.sendFast({ t: 'in', d });
  }

  /** Once per rendered frame: place the other cooks between two host snapshots. */
  render(dt: number): void {
    const n = this.snaps.length;
    if (n === 0) return;
    const latest = this.snaps[n - 1].k;
    const target = latest - DELAY_TICKS;
    if (this.renderK < 0 || Math.abs(target - this.renderK) > 30) this.renderK = target;
    else {
      this.renderK += dt * 60;
      this.renderK += (target - this.renderK) * Math.min(1, dt * 2); // drift gently toward the target delay
    }
    this.renderK = Math.min(this.renderK, latest);

    let a = this.snaps[0];
    let b = a;
    for (const s of this.snaps) {
      if (s.k <= this.renderK) a = b = s;
      else {
        b = s;
        break;
      }
    }
    const f = b.k > a.k ? Math.max(0, Math.min(1, (this.renderK - a.k) / (b.k - a.k))) : 0;
    const level = this.game.level;
    this.game.cooks.forEach((cook, k) => {
      if (this.mine.has(k) || !cook.active) return;
      const A = a.c[k];
      const B = b.c[k];
      cook.x = cook.prevX = A[0] + (B[0] - A[0]) * f;
      cook.z = cook.prevZ = A[1] + (B[1] - A[1]) * f;
      const near = f < 0.5 ? A : B;
      cook.dirX = near[4];
      cook.dirZ = near[5];
      cook.dashT = near[6];
      cook.moving = A[8] + (B[8] - A[8]) * f;
      cook.chopping = near[9] === 1;
      cook.target = cook.findTarget(level);
    });
  }

  statusLine(): string {
    if (this.hostGone) return 'The host left the game';
    if (!this.connected) return this.status;
    const seats = this.mine.size;
    return `Room ${this.code} · connected${seats ? '' : ' · press one of your keys to take a seat'}`;
  }

  private predict(cook: Cook, ctl: ControlState): void {
    cook.prevX = cook.x;
    cook.prevZ = cook.z;
    cook.move(ctl, this.game.level, STEP);
    cook.target = cook.findTarget(this.game.level);
  }

  private looksChoppable(cook: Cook): boolean {
    const t = cook.target;
    if (!t || cook.held) return false;
    if (t.kind === 'sink') return t.count > 0;
    return t.kind === 'board' && !!t.item && t.item.kind === 'ingredient' && !t.item.chopped;
  }

  /** Host says where my cook was after input `ack`: start from there and replay what it hasn't seen yet. */
  private reconcile(snap: Snap): void {
    if (this.game.state !== 'playing') {
      // Between rounds nobody moves: just take the host's positions.
      for (const k of this.mine.keys()) {
        const c = this.game.cooks[k];
        c.x = c.prevX = snap.c[k][0];
        c.z = c.prevZ = snap.c[k][1];
      }
      return;
    }
    for (const [k, dev] of this.mine) {
      const w = snap.c[k];
      const ack = w[10];
      if (ack < 0) continue;
      const cook = this.game.cooks[k];
      const beforeX = cook.x;
      const beforeZ = cook.z;
      cook.x = w[0];
      cook.z = w[1];
      cook.vx = w[2];
      cook.vz = w[3];
      cook.dirX = w[4];
      cook.dirZ = w[5];
      cook.dashT = w[6];
      cook.dashCd = w[7];
      const ctl = this.replayCtl;
      for (const s of this.sent) {
        if (s.dev !== dev || s.seq <= ack) continue;
        ctl.mx = s.mx;
        ctl.mz = s.mz;
        ctl.dash = (s.flags & FLAG_DASH) !== 0;
        ctl.use = (s.flags & FLAG_USE) !== 0;
        cook.move(ctl, this.game.level, STEP);
      }
      const ex = beforeX - cook.x;
      const ez = beforeZ - cook.z;
      const err = Math.hypot(ex, ez);
      this.lastError = err;
      if (err > 0.02) this.corrections++;
      if (err < 1.5) {
        // Shift the last frame by the same amount and fade the difference out visually.
        cook.prevX -= ex;
        cook.prevZ -= ez;
        cook.offX += ex;
        cook.offZ += ez;
      } else {
        cook.prevX = cook.x;
        cook.prevZ = cook.z;
      }
      cook.target = cook.findTarget(this.game.level);
    }
  }

  private refreshMine(): void {
    const prefix = `r${this.id}.`;
    const before = new Set(this.mine.keys());
    this.mine.clear();
    this.game.cooks.forEach((c, k) => {
      if (c.control === 'bot' || !c.control.startsWith(prefix)) return;
      this.mine.set(k, c.control.slice(prefix.length));
      if (!before.has(k)) {
        // New seat: start predicting from the host's latest position.
        const last = this.snaps[this.snaps.length - 1]?.c[k];
        if (last) {
          c.x = c.prevX = last[0];
          c.z = c.prevZ = last[1];
        }
      }
    });
  }

  private onHost(m: HostMsg): void {
    if (m.t === 'w') {
      this.game.importWorld(m);
      this.refreshMine();
    } else if (m.t === 's') {
      if (m.k <= this.lastK) return; // unordered channel: ignore stale snapshots
      this.lastK = m.k;
      this.snapsReceived++;
      this.snaps.push({ k: m.k, c: m.c });
      if (this.snaps.length > 20) this.snaps.shift();
      if (m.lv === this.game.levelIndex) this.game.applyProgress(m.b);
      this.reconcile(this.snaps[this.snaps.length - 1]);
    } else if (m.t === 'fx') {
      for (const e of m.e) {
        if (e[0] === 0) this.sfx.play(e[1] as SfxName, e[2]);
        else this.fx.burst(e[1], e[2], e[3], e[4], e[5], e[6], e[7], e[8], e[9]);
      }
    }
  }

  private lost(): void {
    this.hostGone = true;
    this.connected = false;
    this.status = 'The host left the game';
  }

  private onSignal(m: { t: string; [k: string]: unknown }): void {
    switch (m.t) {
      case 'joined': {
        this.id = Number(m.id);
        this.status = `Joining room ${this.code}…`;
        const link = new PeerLink(0, (data) => this.sig.send({ t: 'signal', to: 0, data }), this.opts);
        link.onMessage = (msg) => this.onHost(msg as unknown as HostMsg);
        link.onOpen = () => {
          this.connected = true;
        };
        link.onClose = () => this.lost();
        this.link = link;
        break;
      }
      case 'signal':
        void this.link?.signal(m.data as never);
        break;
      case 'error':
        this.status = String(m.reason);
        break;
      case 'closed':
        this.lost();
        break;
    }
  }
}
