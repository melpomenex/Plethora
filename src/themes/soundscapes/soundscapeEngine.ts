/**
 * Optional, local-only procedural ambient soundscape engine.
 * Disabled by default; synthesizes gentle filtered noise via Web Audio API
 * with zero external audio requests and automatic ducking when TTS or media plays.
 */
export type SoundscapeId =
  | "fireplace-rain"
  | "underwater-ambience"
  | "terminal-hum"
  | "zen-water-wind"
  | "analogue-machinery"
  | "cosmic-ambience"
  | "forest-rain-wind";

export class AmbientSoundscapeEngine {
  private ctx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private sourceNode: AudioBufferSourceNode | null = null;
  private enabled = false;
  private volume = 0.25;
  private ducked = false;
  private activeId: string | null = null;

  get isPlaying(): boolean {
    return Boolean(this.enabled && this.sourceNode && !this.ducked);
  }

  get isDucked(): boolean {
    return this.ducked;
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.syncGain();
  }

  setMediaOrTtsActive(active: boolean): void {
    this.ducked = active;
    this.syncGain();
  }

  start(id: string): boolean {
    this.activeId = id;
    this.enabled = true;
    if (typeof window === "undefined") return false;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      this.stopNodesOnly();
      if (!this.ctx) this.ctx = new AudioCtx();
      const bufferSize = this.ctx.sampleRate * 2;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      // Brown/pink filtered noise
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut * 2.2;
      }

      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = id === "underwater-ambience" ? 260 : id === "cosmic-ambience" ? 180 : 640;

      const gain = this.ctx.createGain();
      this.gainNode = gain;
      this.syncGain();

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();
      this.sourceNode = src;
      return true;
    } catch {
      return false;
    }
  }

  stop(): void {
    this.enabled = false;
    this.activeId = null;
    this.stopNodesOnly();
  }

  dispose(): void {
    this.stop();
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }

  private stopNodesOnly(): void {
    try {
      this.sourceNode?.stop();
      this.sourceNode?.disconnect();
    } catch {
      // ignore already stopped
    }
    this.sourceNode = null;
    this.gainNode = null;
  }

  private syncGain(): void {
    if (!this.gainNode) return;
    const effective = this.enabled ? (this.ducked ? this.volume * 0.12 : this.volume) : 0;
    this.gainNode.gain.value = effective;
  }
}

export const sharedSoundscapeEngine = new AmbientSoundscapeEngine();
