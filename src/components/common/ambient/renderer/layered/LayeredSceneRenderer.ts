import type { RendererInputs, ThemeRenderer } from "../types";
import { createFrameScheduler, type FrameScheduler } from "../frameScheduler";
import { computeBackingSize, resolveQuality } from "../qualityPolicy";
import type { DiagnosticsSink } from "../diagnostics";
import {
  drawLayeredSceneFrame,
  inputsToStaticOnly,
  type LayeredSceneDefinition,
} from "./layeredSceneTypes";

export interface LayeredSceneRendererOptions {
  host: HTMLElement;
  scene: LayeredSceneDefinition;
  inputs: RendererInputs;
  diagnostics: DiagnosticsSink;
}

/**
 * Composable multi-layer Canvas2D renderer with timestamp-paced scheduling,
 * DPR/backing-store caps, static reduced-motion support, and full disposal.
 */
export class LayeredSceneRenderer implements ThemeRenderer {
  readonly backend = "canvas2d" as const;
  private readonly host: HTMLElement;
  private readonly scene: LayeredSceneDefinition;
  private readonly diagnostics: DiagnosticsSink;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly scheduler: FrameScheduler;
  private inputs: RendererInputs;
  private cssWidth = 0;
  private cssHeight = 0;
  private disposed = false;
  private suspended = false;
  private startTimeMs: number | null = null;

  constructor(opts: LayeredSceneRendererOptions) {
    this.host = opts.host;
    this.scene = opts.scene;
    this.inputs = opts.inputs;
    this.diagnostics = opts.diagnostics;

    this.canvas = document.createElement("canvas");
    this.canvas.className = "w-full h-full block";
    this.canvas.setAttribute("aria-hidden", "true");
    this.host.appendChild(this.canvas);
    this.ctx = this.canvas.getContext("2d");

    this.scheduler = createFrameScheduler({
      draw: (ts) => this.renderAt(ts),
      onFrameCost: (cost) => {
        this.diagnostics.recordFrame(cost, this.scheduler.skipped);
        this.diagnostics.publish();
      },
    });

    const rect = this.host.getBoundingClientRect();
    this.resize(rect.width || window.innerWidth || 1280, rect.height || window.innerHeight || 720);
  }

  private renderAt(timestampMs: number): void {
    if (this.disposed || !this.ctx) return;
    if (this.startTimeMs === null) this.startTimeMs = timestampMs;
    const elapsedSec = (timestampMs - this.startTimeMs) / 1000;
    const staticOnly = inputsToStaticOnly(this.inputs);
    const tier = resolveQuality(this.inputs.environment, "canvas2d");
    const effectiveDensity = this.inputs.density * tier.densityScale;
    drawLayeredSceneFrame(
      this.scene,
      this.ctx,
      this.canvas.width,
      this.canvas.height,
      elapsedSec,
      effectiveDensity,
      staticOnly,
      this.inputs.paletteId
    );
  }

  start(): void {
    if (this.disposed) return;
    this.diagnostics.snapshot.backend = "canvas2d";
    const tier = resolveQuality(this.inputs.environment, "canvas2d");
    this.diagnostics.snapshot.fpsTarget = tier.fps;
    this.diagnostics.snapshot.renderScale = tier.renderScale;

    if (inputsToStaticOnly(this.inputs) || tier.fps === 0) {
      this.renderAt(0);
      this.diagnostics.publish();
      return;
    }

    if (this.inputs.environment.visible && !this.suspended) {
      this.scheduler.start(tier.fps);
    } else {
      this.renderAt(0);
    }
    this.diagnostics.publish();
  }

  suspend(): void {
    this.suspended = true;
    this.scheduler.stop();
  }

  resume(): void {
    this.suspended = false;
    if (this.disposed) return;
    const tier = resolveQuality(this.inputs.environment, "canvas2d");
    if (!inputsToStaticOnly(this.inputs) && tier.fps > 0 && this.inputs.environment.visible) {
      this.scheduler.start(tier.fps);
    }
  }

  resize(width: number, height: number): void {
    if (this.disposed) return;
    this.cssWidth = Math.max(0, width);
    this.cssHeight = Math.max(0, height);
    const tier = resolveQuality(this.inputs.environment, "canvas2d");
    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const backing = computeBackingSize(this.cssWidth, this.cssHeight, dpr, tier.renderScale);
    if (backing.width > 0 && backing.height > 0) {
      if (this.canvas.width !== backing.width) this.canvas.width = backing.width;
      if (this.canvas.height !== backing.height) this.canvas.height = backing.height;
      this.diagnostics.snapshot.renderWidth = backing.width;
      this.diagnostics.snapshot.renderHeight = backing.height;
      if (inputsToStaticOnly(this.inputs) || !this.scheduler.running) {
        this.renderAt(this.startTimeMs ?? 0);
      }
    }
  }

  updateInputs(inputs: RendererInputs): void {
    this.inputs = inputs;
    if (this.disposed) return;
    const tier = resolveQuality(this.inputs.environment, "canvas2d");
    this.diagnostics.snapshot.fpsTarget = tier.fps;
    this.diagnostics.snapshot.density = inputs.density;
    this.diagnostics.snapshot.onBattery = inputs.environment.onBattery;
    this.diagnostics.snapshot.reducedMotion = inputs.environment.reducedMotion;
    this.diagnostics.snapshot.visible = inputs.environment.visible;

    if (inputsToStaticOnly(this.inputs) || tier.fps === 0 || !this.inputs.environment.visible || this.suspended) {
      this.scheduler.stop();
      this.renderAt(this.startTimeMs ?? 0);
    } else {
      this.scheduler.setFps(tier.fps);
      if (!this.scheduler.running) this.scheduler.start(tier.fps);
    }
    this.diagnostics.publish();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.scheduler.stop();
    this.canvas.width = 0;
    this.canvas.height = 0;
    this.canvas.remove();
  }
}
