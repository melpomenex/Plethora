import { invokeCommand } from "../tauri";
import type { WordTiming } from "../../utils/wordTimings";

export interface YouTubeTranscriptSegment {
  text: string;
  start: number;
  duration: number;
  words?: WordTiming[];
}

export type TranscriptProvenance =
  | { source: "local-file"; authorization: "user-confirmed" }
  | { source: "on-device"; authorization: "public-captions" }
  | { source: "local-cache"; authorization: "unknown" };

export interface TranscriptProvider {
  read(videoId: string, language?: string, options?: { documentId?: string; forceRefresh?: boolean }): Promise<SourceChainResult>;
}

export type SourceChainResult = TranscriptProvenance & {
  segments: YouTubeTranscriptSegment[];
  language?: string;
};

type OnDeviceTranscriptResult =
  | { status: "ok"; segments: YouTubeTranscriptSegment[]; language: string }
  | { status: "err"; kind: string; detail: string };

const localCacheAndInnerTube: TranscriptProvider = {
  async read(videoId, language, options) {
    if (!options?.forceRefresh) {
      try {
        const cached = await invokeCommand<YouTubeTranscriptSegment[]>("get_youtube_transcript_by_id", {
          videoId,
          language,
          documentId: options?.documentId,
        });
        if (cached?.length) {
          return { segments: cached, language, source: "local-cache", authorization: "unknown" };
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err ?? "");
        if (msg.includes("NoCaptions")) {
          throw new Error(msg);
        }
        // Otherwise fall through to on-device InnerTube fetch.
      }
    }

    const result = await invokeCommand<OnDeviceTranscriptResult>("fetch_youtube_transcript_on_device", {
      videoId,
      language,
      documentId: options?.documentId,
      forceRefresh: options?.forceRefresh,
    });
    if (result?.status === "ok" && result.segments?.length) {
      return {
        segments: result.segments,
        language: result.language || language,
        source: "on-device",
        authorization: "public-captions",
      };
    }
    if (result?.status === "err") {
      throw new Error(`${result.kind}: ${result.detail}`);
    }
    throw new Error("No local transcript. Import an authorized caption file.");
  },
};

export const resolveTranscript = localCacheAndInnerTube.read;

function seconds(value: string): number {
  const match = /^(?:(\d{2,}):)?([0-5]\d):([0-5]\d)[,.](\d{3})$/.exec(value);
  if (!match) throw new Error("Invalid caption timestamp");
  const result = Number(match[1] || 0) * 3600 + Number(match[2]) * 60 + Number(match[3]) + Number(match[4]) / 1000;
  if (!Number.isFinite(result)) throw new Error("Invalid caption timestamp");
  return result;
}

export function parseLocalCaptions(filename: string, input: string): YouTubeTranscriptSegment[] {
  const text = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  if (!text || text.includes("\0")) throw new Error("Empty or invalid transcript");
  if (/\.txt$/i.test(filename)) return [{ start: 0, duration: 0, text }];
  if (!/\.(srt|vtt)$/i.test(filename)) throw new Error("Choose an SRT, VTT or TXT file");
  const cues: YouTubeTranscriptSegment[] = [];
  for (const block of text.split(/\n[ \t]*\n+/)) {
    const lines = block.split("\n");
    if (/\.vtt$/i.test(filename) && /^(WEBVTT|NOTE|STYLE|REGION)(\s|$)/.test(lines[0])) continue;
    if (!lines[0].includes("-->")) lines.shift();
    const timing = /^(\S+)\s+-->\s+(\S+)(?:\s+.*)?$/.exec(lines.shift()?.trim() ?? "");
    const body = lines.join("\n").replace(/<[^>]*>/g, "").trim();
    if (!timing || body.includes("-->")) throw new Error("Invalid caption cue");
    const start = seconds(timing[1]);
    const end = seconds(timing[2]);
    if (end <= start || start < (cues.at(-1)?.start ?? 0)) throw new Error("Invalid caption order");
    // Some exported tracks contain timed intervals with no caption text.
    if (!body) continue;
    cues.push({ text: body, start, duration: end - start });
  }
  if (!cues.length) throw new Error("No caption cues found");
  return cues;
}

export async function importLocalCaptions(videoId: string, documentId: string | undefined, file: File, language: string, authorized: boolean) {
  if (!authorized) throw new Error("Permission to use this transcript is required");
  if (file.size > 8 * 1024 * 1024) throw new Error("Choose a transcript smaller than 8 MB");
  const segments = parseLocalCaptions(file.name, await file.text());
  await invokeCommand("save_youtube_transcript_segments", {
    videoId, documentId, language: language.trim() || null, segments, authorized: true,
  });
  return { source: "local-file", authorization: "user-confirmed", segments, language } satisfies SourceChainResult;
}
