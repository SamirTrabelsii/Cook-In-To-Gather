export interface FrameStats {
  fps: number;
  avgMs: number;
  /** "1% low": average FPS of the slowest 1% of frames. */
  low1Fps: number;
  worstMs: number;
  cpuMs: number;
}

const N = 240;

/** Rolling window of the last 240 frames. Preallocated, so measuring adds no garbage. */
export class PerfMeter {
  hitches = 0;
  frames = 0;
  private frame = new Float32Array(N);
  private cpu = new Float32Array(N);
  private scratch = new Float32Array(N);
  private i = 0;
  private count = 0;

  push(frameMs: number, cpuMs: number): void {
    this.frame[this.i] = frameMs;
    this.cpu[this.i] = cpuMs;
    this.i = (this.i + 1) % N;
    this.count = Math.min(this.count + 1, N);
    this.frames++;
    if (frameMs > 50 && this.frames > 30) this.hitches++;
  }

  stats(out: FrameStats): FrameStats {
    const k = this.count;
    if (k === 0) return out;
    let sum = 0;
    let cpu = 0;
    for (let n = 0; n < k; n++) {
      sum += this.frame[n];
      cpu += this.cpu[n];
    }
    const sorted = this.scratch.subarray(0, k);
    sorted.set(this.frame.subarray(0, k));
    sorted.sort();
    const worstCount = Math.max(1, Math.floor(k / 100));
    let worstSum = 0;
    for (let n = k - worstCount; n < k; n++) worstSum += sorted[n];
    out.avgMs = sum / k;
    out.fps = 1000 / out.avgMs;
    out.low1Fps = 1000 / (worstSum / worstCount);
    out.worstMs = sorted[k - 1];
    out.cpuMs = cpu / k;
    return out;
  }
}
