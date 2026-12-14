/**
 * Optional fake network trouble for testing, set on one side only:
 * ?lag=ms adds that much round-trip delay (half each way), ?loss=% drops that share of fast packets both ways.
 */
export interface NetOptions {
  lag: number;
  loss: number;
}

// Public STUN server: lets two browsers on different networks find a direct route.
// Players behind strict NATs would also need a TURN relay (not included in this test).
const ICE: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];

type SignalData = { sdp?: RTCSessionDescriptionInit; c?: RTCIceCandidateInit };

/**
 * One WebRTC connection with two data channels:
 * "fast" is unordered with no retransmits (like UDP) for inputs and snapshots,
 * "sure" is reliable and ordered for world changes, effects and joins.
 */
export class PeerLink {
  readonly pc: RTCPeerConnection;
  private fast: RTCDataChannel;
  private sure: RTCDataChannel;
  private chain: Promise<void> = Promise.resolve();
  private pingTimer = 0;
  private openCount = 0;
  open = false;
  closed = false;
  rtt = 0;
  bytesIn = 0;
  bytesOut = 0;
  onMessage: (m: { t: string; [k: string]: unknown }) => void = () => {};
  onOpen: () => void = () => {};
  onClose: () => void = () => {};

  constructor(
    readonly id: number,
    private sendSignal: (data: SignalData) => void,
    private opts: NetOptions,
  ) {
    this.pc = new RTCPeerConnection({ iceServers: ICE });
    // "negotiated" channels are created identically on both sides: no extra handshake.
    this.fast = this.pc.createDataChannel('fast', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 });
    this.sure = this.pc.createDataChannel('sure', { negotiated: true, id: 1, ordered: true });
    this.pc.onicecandidate = (e) => {
      if (e.candidate) this.sendSignal({ c: e.candidate.toJSON() });
    };
    this.pc.onconnectionstatechange = () => {
      const s = this.pc.connectionState;
      if (s === 'failed' || s === 'closed') this.close();
    };
    for (const ch of [this.fast, this.sure]) {
      ch.onopen = () => {
        if (++this.openCount === 2) {
          this.open = true;
          this.pingTimer = window.setInterval(() => this.sendSure({ t: 'ping', c: performance.now() }), 1000);
          this.onOpen();
        }
      };
      ch.onclose = () => this.close();
      ch.onmessage = (e) => this.arrive(ch === this.fast, String(e.data));
    }
  }

  async offer(): Promise<void> {
    await this.pc.setLocalDescription(await this.pc.createOffer());
    this.sendSignal({ sdp: this.pc.localDescription!.toJSON() });
  }

  /** Handle offer/answer/candidates in arrival order. */
  signal(data: SignalData): Promise<void> {
    this.chain = this.chain.then(async () => {
      if (data.sdp) {
        await this.pc.setRemoteDescription(data.sdp);
        if (data.sdp.type === 'offer') {
          await this.pc.setLocalDescription(await this.pc.createAnswer());
          this.sendSignal({ sdp: this.pc.localDescription!.toJSON() });
        }
      } else if (data.c) {
        await this.pc.addIceCandidate(data.c).catch(() => {});
      }
    });
    return this.chain;
  }

  sendFast(m: unknown): void {
    if (!this.open) return;
    if (this.opts.loss > 0 && Math.random() * 100 < this.opts.loss) return;
    this.transmit(this.fast, JSON.stringify(m));
  }

  sendSure(m: unknown): void {
    if (!this.open) return;
    this.transmit(this.sure, JSON.stringify(m));
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.open = false;
    clearInterval(this.pingTimer);
    this.pc.close();
    this.onClose();
  }

  private transmit(ch: RTCDataChannel, s: string): void {
    this.bytesOut += s.length;
    const go = () => {
      if (ch.readyState === 'open') ch.send(s);
    };
    if (this.opts.lag > 0) setTimeout(go, this.opts.lag / 2);
    else go();
  }

  private arrive(fast: boolean, s: string): void {
    if (fast && this.opts.loss > 0 && Math.random() * 100 < this.opts.loss) return;
    if (this.opts.lag > 0) setTimeout(() => this.receive(s), this.opts.lag / 2);
    else this.receive(s);
  }

  private receive(s: string): void {
    this.bytesIn += s.length;
    let m: { t: string; c?: number; [k: string]: unknown };
    try {
      m = JSON.parse(s);
    } catch {
      return;
    }
    if (m.t === 'ping') return this.sendSure({ t: 'pong', c: m.c });
    if (m.t === 'pong') {
      const sample = performance.now() - Number(m.c);
      this.rtt = this.rtt ? this.rtt * 0.7 + sample * 0.3 : sample;
      return;
    }
    this.onMessage(m);
  }
}
