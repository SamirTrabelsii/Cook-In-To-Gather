export type SfxName =
  | 'pickup'
  | 'drop'
  | 'chop'
  | 'chopDone'
  | 'serve'
  | 'wrong'
  | 'dash'
  | 'order'
  | 'expire'
  | 'join'
  | 'bin'
  | 'start'
  | 'end'
  | 'clank'
  | 'splash'
  | 'water'
  | 'plant'
  | 'harvest'
  | 'plop'
  | 'pour'
  | 'clink'
  | 'wash'
  | 'bubble'
  | 'ding'
  | 'alarm'
  /** Soft clock tick while food is about to burn; it comes faster as it gets closer. */
  | 'tick'
  | 'combo'
  | 'burnt'
  | 'ripe'
  | 'select'
  | 'star'
  | 'swap'
  | 'ping'
  | 'rain'
  | 'heat';

export type MusicMode = 'off' | 'menu' | 'play';

/** Four-bar loop: C, A minor, F, G. Each chord is three MIDI notes. */
const CHORDS = [
  [60, 64, 67],
  [57, 60, 64],
  [53, 57, 60],
  [55, 59, 62],
];
/** A fixed little tune over the loop: [bar, step, midi note, length in steps]. Written for this game. */
const TUNE: [number, number, number, number][] = [
  [0, 0, 76, 3],
  [0, 4, 79, 2],
  [0, 6, 76, 2],
  [0, 10, 74, 2],
  [0, 12, 72, 4],
  [1, 0, 72, 3],
  [1, 4, 76, 2],
  [1, 8, 74, 2],
  [1, 10, 72, 2],
  [1, 12, 69, 4],
  [2, 0, 69, 3],
  [2, 4, 72, 2],
  [2, 6, 77, 2],
  [2, 10, 76, 2],
  [2, 12, 74, 4],
  [3, 0, 74, 2],
  [3, 2, 76, 2],
  [3, 4, 79, 4],
  [3, 10, 81, 2],
  [3, 12, 79, 4],
];
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/**
 * Every sound and the music are synthesised with Web Audio, so there is nothing to download.
 * The voice of the game is a wooden toybox: marimba (`mallet`) and wood blocks (`wood`).
 */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private volumes = { master: 0.8, music: 0.5, sfx: 0.9 };
  private mode: MusicMode = 'off';
  private fast = false;
  private step = 0;
  private nextAt = 0;
  private timer = 0;
  played = 0;

  /** Must run inside a key or pointer handler: browsers keep audio locked until then. */
  unlock(): void {
    if (!this.ctx) {
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      const comp = ctx.createDynamicsCompressor();
      comp.connect(ctx.destination);
      const master = ctx.createGain();
      master.connect(comp);
      const sfxBus = ctx.createGain();
      sfxBus.connect(master);
      const musicBus = ctx.createGain();
      musicBus.connect(master);
      const len = Math.floor(ctx.sampleRate * 0.5);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let k = 0; k < len; k++) d[k] = Math.random() * 2 - 1;
      this.ctx = ctx;
      this.master = master;
      this.sfxBus = sfxBus;
      this.musicBus = musicBus;
      this.noise = buf;
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  get running(): boolean {
    return this.ctx?.state === 'running';
  }

  /** Output latency the browser reports, in ms. */
  get latencyMs(): number | null {
    const c = this.ctx;
    if (!c) return null;
    return Math.round(((c.baseLatency || 0) + (c.outputLatency || 0)) * 1000);
  }

  setVolumes(v: { master: number; music: number; sfx: number }): void {
    this.volumes = { ...v };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master!.gain.setTargetAtTime(this.volumes.master * 0.6, t, 0.02);
    this.sfxBus!.gain.setTargetAtTime(this.volumes.sfx, t, 0.02);
    this.musicBus!.gain.setTargetAtTime(this.volumes.music * 0.55, t, 0.02);
  }

  /** Background music: a calm loop on menus, a busier one while cooking, faster near the end. */
  setMusic(mode: MusicMode, fast = false): void {
    this.fast = fast;
    if (mode === this.mode) return;
    this.mode = mode;
    clearInterval(this.timer);
    if (mode === 'off') return;
    this.step = 0;
    this.nextAt = 0;
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  private schedule(): void {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    if (this.nextAt < c.currentTime) this.nextAt = c.currentTime + 0.05;
    const bpm = this.mode === 'menu' ? 92 : this.fast ? 138 : 118;
    const stepDur = 60 / bpm / 4;
    while (this.nextAt < c.currentTime + 0.15) {
      this.playStep(this.step, this.nextAt, stepDur);
      this.nextAt += stepDur;
      this.step = (this.step + 1) % 64;
    }
  }

  private playStep(n: number, t: number, len: number): void {
    const bar = n >> 4;
    const s = n & 15;
    const chord = CHORDS[bar];
    const bus = this.musicBus!;
    const at = t - this.ctx!.currentTime;
    // A little toy band: marimba, wood blocks, a shaker and a soft plucked bass.
    if (this.mode === 'menu') {
      if (s % 4 === 0) this.mallet(hz(chord[(s >> 2) % 3] + 12), len * 6, 0.12, (s / 8 - 1) * 0.4, at, bus);
      if (s === 0) this.tone(hz(chord[0] - 24), 0, len * 14, 'sine', 0.12, 0, at, bus, 0.05);
      if (s === 10) this.mallet(hz(chord[2] + 12), len * 5, 0.08, 0.3, at, bus);
      return;
    }
    if (s % 4 === 0) this.wood(150, 0.3, 0, at, bus);
    if (s % 2 === 1) this.hiss(0.035, 6500, 1.2, 0.035, 0.25, at, 'bandpass', 6500, bus);
    if (s === 4 || s === 12) this.wood(820, 0.16, -0.15, at, bus);
    if (s === 0 || s === 6 || s === 8 || s === 14) this.tone(hz(chord[0] - 24), 0, len * 1.6, 'triangle', 0.3, 0, at, bus);
    if (s % 2 === 0) {
      const m = chord[[0, 1, 2, 1][(s >> 1) % 4]] + 12;
      this.mallet(hz(m), len * 2.2, 0.05, s % 4 === 0 ? -0.35 : 0.35, at, bus);
    }
    for (const [b, st, note, l] of TUNE) {
      if (b === bar && st === s) this.mallet(hz(note), len * Math.max(3, l * 1.5), 0.11, 0, at, bus);
    }
  }

  play(name: SfxName, pan = 0): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    this.played++;
    switch (name) {
      case 'pickup':
        this.wood(950, 0.32, pan);
        this.mallet(1318.5, 0.18, 0.12, pan, 0.03);
        break;
      case 'drop':
        this.wood(330, 0.35, pan);
        break;
      case 'chop':
        // A knife on a wooden board: a short knock plus a crisp click.
        this.wood(520, 0.17, pan);
        this.hiss(0.03, 3000, 4, 0.15, pan);
        break;
      case 'chopDone':
        this.mallet(1318.5, 0.25, 0.22, pan);
        this.mallet(1760, 0.3, 0.2, pan, 0.08);
        break;
      case 'serve':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, k) => this.mallet(f, 0.45, 0.26, pan, k * 0.07));
        break;
      case 'wrong':
        this.wood(220, 0.24, pan);
        this.wood(175, 0.24, pan, 0.11);
        break;
      case 'dash':
        this.hiss(0.18, 500, 1.2, 0.35, pan, 0, 'bandpass', 2600);
        break;
      case 'order':
        this.mallet(1318.5, 0.6, 0.18, 0);
        this.mallet(1975.5, 0.5, 0.08, 0, 0.06);
        break;
      case 'expire':
        [440, 349.23, 293.66].forEach((f, k) => this.mallet(f, 0.4, 0.2, 0, k * 0.1));
        break;
      case 'join':
        this.mallet(392, 0.3, 0.25, pan);
        this.mallet(587.33, 0.4, 0.22, pan, 0.09);
        break;
      case 'bin':
        this.hiss(0.14, 500, 0.8, 0.4, pan, 0, 'lowpass');
        this.tone(200, 90, 0.14, 'sine', 0.35, pan);
        break;
      case 'start':
        [392, 523.25, 659.25, 783.99].forEach((f, k) => this.mallet(f, 0.4, 0.22, 0, k * 0.09));
        break;
      case 'end':
        [783.99, 659.25, 523.25, 392].forEach((f, k) => this.mallet(f, 0.5, 0.22, 0, k * 0.12));
        break;
      case 'clank':
        this.tone(900, 700, 0.12, 'square', 0.08, pan);
        this.tone(1430, 1100, 0.18, 'sine', 0.12, pan);
        break;
      case 'splash':
        this.hiss(0.3, 1400, 0.7, 0.45, pan, 0, 'bandpass', 600);
        break;
      case 'water':
        this.hiss(0.45, 2600, 1.5, 0.3, pan, 0, 'bandpass', 1500);
        break;
      case 'plant':
        this.hiss(0.12, 400, 0.8, 0.4, pan, 0, 'lowpass');
        this.tone(330, 440, 0.12, 'triangle', 0.25, pan, 0.06);
        break;
      case 'harvest':
        this.tone(250, 600, 0.12, 'sine', 0.4, pan);
        this.tone(660, 990, 0.12, 'triangle', 0.25, pan, 0.1);
        break;
      case 'plop':
        this.wood(260, 0.3, pan);
        this.tone(500, 200, 0.1, 'sine', 0.3, pan);
        break;
      case 'pour':
        this.hiss(0.35, 700, 1.2, 0.35, pan, 0, 'bandpass', 1400);
        this.tone(400, 700, 0.3, 'sine', 0.12, pan);
        break;
      case 'clink':
        this.tone(2100, 2100, 0.12, 'sine', 0.16, pan);
        this.tone(2650, 2650, 0.1, 'sine', 0.1, pan, 0.05);
        break;
      case 'wash':
        this.hiss(0.18, 1800, 1.2, 0.25, pan, 0, 'bandpass', 900);
        break;
      case 'bubble':
        this.tone(180 + Math.random() * 120, 420, 0.07, 'sine', 0.12, pan);
        this.tone(220 + Math.random() * 120, 520, 0.06, 'sine', 0.1, pan, 0.12);
        break;
      case 'ding':
        this.tone(1568, 1568, 0.6, 'sine', 0.22, pan);
        this.tone(2093, 2093, 0.5, 'sine', 0.12, pan, 0.1);
        break;
      case 'alarm':
        this.tone(1250, 1250, 0.08, 'square', 0.08, pan);
        break;
      case 'tick':
        // A soft wooden clock tick: small, high and short, so it warns without nagging.
        this.wood(1700, 0.12, pan);
        break;
      case 'combo':
        this.mallet(1046.5, 0.3, 0.16, 0, 0.18);
        this.mallet(1568, 0.35, 0.14, 0, 0.25);
        break;
      case 'burnt':
        this.hiss(0.6, 900, 0.6, 0.4, pan, 0, 'lowpass', 200);
        this.tone(220, 110, 0.5, 'sawtooth', 0.1, pan);
        break;
      case 'ripe':
        [784, 988, 1175].forEach((f, k) => this.mallet(f, 0.35, 0.18, pan, k * 0.06));
        break;
      case 'select':
        this.wood(1100, 0.2, 0);
        break;
      case 'ping':
        // Two temple-block taps.
        this.wood(1050, 0.28, pan);
        this.wood(1400, 0.24, pan, 0.08);
        break;
      case 'rain':
        this.hiss(2.2, 2400, 0.5, 0.18, 0, 0, 'lowpass', 1200);
        this.tone(110, 60, 0.9, 'sine', 0.35, 0, 0.05);
        break;
      case 'heat':
        this.tone(220, 440, 0.7, 'triangle', 0.15, 0);
        this.tone(330, 660, 0.7, 'triangle', 0.1, 0, 0.12);
        break;
      case 'swap':
        this.mallet(880, 0.2, 0.2, pan);
        this.mallet(1318.5, 0.3, 0.2, pan, 0.07);
        break;
      case 'star':
        this.mallet(1975.5, 0.6, 0.28, 0);
        this.mallet(2637, 0.5, 0.12, 0, 0.05);
        break;
    }
  }

  /** Marimba-like mallet note: a sine plus its bright 4th-partial overtone, quick attack, natural decay. */
  private mallet(f: number, dur: number, vol: number, pan: number, delay = 0, bus?: AudioNode): void {
    this.tone(f, 0, dur, 'sine', vol, pan, delay, bus, 0.003);
    this.tone(f * 3.93, 0, Math.min(0.12, dur * 0.3), 'sine', vol * 0.22, pan, delay, bus, 0.002);
  }

  /** Hollow wooden knock (wood block, toy drum): a falling sine plus a short click of noise. */
  private wood(f: number, vol: number, pan: number, delay = 0, bus?: AudioNode): void {
    this.tone(f, f * 0.72, 0.07, 'sine', vol, pan, delay, bus, 0.002);
    this.hiss(0.02, f * 2.2, 3, vol * 0.35, pan, delay, 'bandpass', f * 2.2, bus);
  }

  private out(pan: number, bus: AudioNode): AudioNode {
    const p = this.ctx!.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(bus);
    return p;
  }

  private envelope(g: GainNode, t: number, dur: number, vol: number, attack = 0.008): void {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  /** f1 = 0 keeps the pitch steady. */
  private tone(f0: number, f1: number, dur: number, type: OscillatorType, vol: number, pan: number, delay = 0, bus?: AudioNode, attack = 0.008): void {
    const c = this.ctx!;
    const t = c.currentTime + Math.max(0, delay);
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain();
    this.envelope(g, t, dur, vol, attack);
    o.connect(g).connect(this.out(pan, bus ?? this.sfxBus!));
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private hiss(
    dur: number,
    freq: number,
    q: number,
    vol: number,
    pan: number,
    delay = 0,
    type: BiquadFilterType = 'bandpass',
    freqEnd = freq,
    bus?: AudioNode,
  ): void {
    const c = this.ctx!;
    const t = c.currentTime + Math.max(0, delay);
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd !== freq) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = c.createGain();
    this.envelope(g, t, dur, vol);
    src.connect(f).connect(g).connect(this.out(pan, bus ?? this.sfxBus!));
    src.start(t, Math.random() * 0.3);
    src.stop(t + dur + 0.02);
  }
}
