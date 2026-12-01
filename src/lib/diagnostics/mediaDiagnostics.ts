/**
 * Unified media playback diagnostics & stall classification helper.
 * Covers YouTube, local video, podcasts, audiobooks, audio, and TTS.
 */

import { createCorrelationId, emitDiagnostic, type DiagnosticLevel } from "./client";

export type MediaSourceType = "youtube" | "local_video" | "podcast" | "audiobook" | "audio" | "tts";
export type MediaBackendType = "youtube_iframe" | "html5_video" | "html5_audio" | "webkitgtk" | "native_android" | "pocket_tts";

export interface MediaDiagnosticSession {
  correlationId: string;
  sourceType: MediaSourceType;
  backend: MediaBackendType;
  startBuffering: (positionSeconds?: number) => void;
  endBuffering: (positionSeconds?: number) => void;
  recordLifecycle: (
    event: string,
    opts?: {
      level?: DiagnosticLevel;
      positionSeconds?: number;
      bufferedSeconds?: number;
      durationMs?: number;
      codec?: string;
      errorCode?: string;
      uiResponsive?: boolean;
    },
  ) => void;
  recordStall: (positionSeconds?: number, bufferedSeconds?: number, stallDurationMs?: number) => void;
  dispose: () => void;
}

export const MEDIA_STALL_THRESHOLD_MS = 3500;

export function createMediaDiagnosticSession(
  sourceType: MediaSourceType,
  backend: MediaBackendType,
): MediaDiagnosticSession {
  const correlationId = createCorrelationId("media");
  let bufferingStartedAt: number | null = null;
  let stallTimer: ReturnType<typeof setTimeout> | null = null;

  const emit = (
    level: DiagnosticLevel,
    event: string,
    durationMs?: number,
    metadata: Record<string, unknown> = {},
  ) => {
    emitDiagnostic({
      level,
      subsystem: "media",
      component: `${sourceType}:${backend}`,
      event,
      correlation_id: correlationId,
      duration_ms: durationMs,
      metadata: {
        source_type: sourceType,
        player_backend: backend,
        ...metadata,
      },
    });
  };

  emit("info", "player_initialized");

  return {
    correlationId,
    sourceType,
    backend,
    startBuffering(positionSeconds?: number) {
      if (bufferingStartedAt !== null) return;
      bufferingStartedAt = performance.now();
      emit("debug", "buffering_started", undefined, {
        ...(positionSeconds !== undefined ? { playback_position_seconds: positionSeconds } : {}),
      });
      stallTimer = setTimeout(() => {
        const elapsed = bufferingStartedAt !== null ? Math.round(performance.now() - bufferingStartedAt) : MEDIA_STALL_THRESHOLD_MS;
        emit("warn", "playback_stall", elapsed, {
          ui_responsive: true,
          ...(positionSeconds !== undefined ? { playback_position_seconds: positionSeconds } : {}),
        });
      }, MEDIA_STALL_THRESHOLD_MS);
    },
    endBuffering(positionSeconds?: number) {
      if (stallTimer) {
        clearTimeout(stallTimer);
        stallTimer = null;
      }
      if (bufferingStartedAt !== null) {
        const dur = Math.round(performance.now() - bufferingStartedAt);
        bufferingStartedAt = null;
        emit("debug", "buffering_ended", dur, {
          ...(positionSeconds !== undefined ? { playback_position_seconds: positionSeconds } : {}),
        });
      }
    },
    recordLifecycle(event, opts = {}) {
      emit(opts.level ?? "info", event, opts.durationMs, {
        ...(opts.positionSeconds !== undefined ? { playback_position_seconds: opts.positionSeconds } : {}),
        ...(opts.bufferedSeconds !== undefined ? { buffered_seconds: opts.bufferedSeconds } : {}),
        ...(opts.codec ? { codec: opts.codec } : {}),
        ...(opts.errorCode ? { error_code: opts.errorCode } : {}),
        ...(opts.uiResponsive !== undefined ? { ui_responsive: opts.uiResponsive } : {}),
      });
    },
    recordStall(positionSeconds?: number, bufferedSeconds?: number, stallDurationMs?: number) {
      emit("warn", "playback_stall", stallDurationMs, {
        ui_responsive: true,
        ...(positionSeconds !== undefined ? { playback_position_seconds: positionSeconds } : {}),
        ...(bufferedSeconds !== undefined ? { buffered_seconds: bufferedSeconds } : {}),
      });
    },
    dispose() {
      if (stallTimer) {
        clearTimeout(stallTimer);
        stallTimer = null;
      }
      emit("info", "player_disposed");
    },
  };
}
