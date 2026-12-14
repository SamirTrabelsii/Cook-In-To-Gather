export interface BenchStage {
  label: string;
  stress: number;
  instanced: boolean;
}

export interface BenchResult {
  label: string;
  objects: number;
  drawCalls: number;
  fps: number;
  low1Fps: number;
  worstMs: number;
  cpuMs: number;
}

export const STAGES: BenchStage[] = [
  { label: 'Kitchen + 4 cooks', stress: 0, instanced: false },
  { label: '+250 separate objects', stress: 1, instanced: false },
  { label: '+1,000 separate objects', stress: 2, instanced: false },
  { label: '+3,000 separate objects', stress: 3, instanced: false },
  { label: '+3,000 instanced objects', stress: 3, instanced: true },
];

/** Runs each stage for a warm-up and a measured window, then reports. */
export class Bench {
  running = false;
  results: BenchResult[] = [];
  private stage = -1;
  private t = 0;
  private frames: number[] = [];
  private cpu: number[] = [];

  constructor(
    private apply: (s: BenchStage) => void,
    private onDone: (r: BenchResult[]) => void,
    private warmS = 2,
    private measureS = 6,
  ) {}

  get label(): string {
    return this.running ? `${this.stage + 1}/${STAGES.length} · ${STAGES[this.stage].label}` : '';
  }

  start(): void {
    this.running = true;
    this.results = [];
    this.stage = -1;
    this.next();
  }

  frame(frameMs: number, cpuMs: number, drawCalls: number, objects: number): void {
    if (!this.running) return;
    this.t += frameMs / 1000;
    if (this.t < this.warmS) return;
    this.frames.push(frameMs);
    this.cpu.push(cpuMs);
    if (this.t < this.warmS + this.measureS) return;

    const n = this.frames.length;
    const avg = this.frames.reduce((a, b) => a + b, 0) / n;
    const sorted = [...this.frames].sort((a, b) => b - a);
    const worst = sorted.slice(0, Math.max(1, Math.floor(n / 100)));
    this.results.push({
      label: STAGES[this.stage].label,
      objects,
      drawCalls,
      fps: 1000 / avg,
      low1Fps: 1000 / (worst.reduce((a, b) => a + b, 0) / worst.length),
      worstMs: sorted[0],
      cpuMs: this.cpu.reduce((a, b) => a + b, 0) / n,
    });
    this.next();
  }

  private next(): void {
    this.stage++;
    if (this.stage >= STAGES.length) {
      this.running = false;
      this.onDone(this.results);
      return;
    }
    this.apply(STAGES[this.stage]);
    this.t = 0;
    this.frames = [];
    this.cpu = [];
  }
}
