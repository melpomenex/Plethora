/**
 * Local-only Web Audio analyser for Plethora media elements.
 * Never captures microphone input, never captures unrelated system audio,
 * and smooths energy to prevent photosensitive beat flashing.
 */
export class LocalMediaAudioAnalyser {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private bins: Uint8Array<ArrayBuffer> | null = null;
  private smoothedEnergy = 0;

  attach(mediaElement: HTMLMediaElement): boolean {
    if (typeof window === "undefined") return false;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      if (!this.ctx) this.ctx = new AudioCtx();
      const source = this.ctx.createMediaElementSource(mediaElement);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.88;
      source.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
      this.bins = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      return true;
    } catch {
      return false;
    }
  }

  sampleEnergy(): number {
    if (!this.analyser || !this.bins) return 0;
    this.analyser.getByteFrequencyData(this.bins);
    let sum = 0;
    for (let i = 0; i < this.bins.length; i++) sum += this.bins[i];
    const raw = sum / (this.bins.length * 255);
    // Low-pass smoothing prevents sudden flashes
    this.smoothedEnergy = this.smoothedEnergy * 0.85 + raw * 0.15;
    return Math.min(1, Math.max(0, this.smoothedEnergy));
  }

  dispose(): void {
    this.analyser?.disconnect();
    this.ctx?.close().catch(() => {});
    this.analyser = null;
    this.ctx = null;
    this.bins = null;
    this.smoothedEnergy = 0;
  }
}
