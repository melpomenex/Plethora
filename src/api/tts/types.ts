import type { Settings } from "../../stores/settingsStore";
import type { TTSProviderSettings, TTSSettings, TTSVoiceProfile } from "../../utils/ttsSettings";
import type { WordTiming } from "../../utils/wordTimings";
import type { PocketTTSSource } from "../pocketTts";
import type { PocketQuantization } from "./pocketCatalog";

export type TTSProviderId =
  | "fal"
  | "groq"
  | "pocket"
  | "kokoro"
  | "chatterbox"
  | "system"
  | "openrouter"
  | "elevenlabs"
  | "openai"
  | "openai-compatible"
  | "android"
  /** Scenario-harness-only synthetic provider (no network, no voices);
   *  registered exclusively by the memory-scenario host. */
  | "scenario-synth";

export type TTSProviderKind = "cloud" | "local";

export interface TTSBorrowSource {
  store: "llmProviders" | "audioTranscription";
  provider?: string;
}

export interface TTSAdapterAuth {
  mode: "none" | "apiKey" | "borrowed";
  borrowFrom?: TTSBorrowSource;
  docsUrl?: string;
}

export interface TTSAdapterCapabilities {
  supportsSpeed: boolean;
  supportsInstructions: boolean;
  supportsCloning: boolean;
  supportsCustomVoiceIds: boolean;
  /** Whether the adapter can return measured word timings with its audio. */
  supportsWordTimings: boolean;
  audioFormats: readonly string[];
  maxInputChars: number;
}

export interface TTSModelPricing {
  prompt?: string | number;
  completion?: string | number;
}

export interface TTSModelInfo {
  id: string;
  name: string;
  description?: string;
  vendor?: string;
  supportedVoices: readonly string[] | null;
  supportedParameters: readonly string[];
  contextLength?: number;
  pricing?: TTSModelPricing;
  costPerMillionTokens?: number;
  costTier?: "low" | "medium" | "high";
}

export interface TTSVoiceInfo {
  id: string;
  name: string;
  provider: TTSProviderId;
  modelId: string;
  vendor?: string;
  language?: string;
  gender?: string;
  style?: string;
  kind?: TTSVoiceProfile["kind"];
  metadata?: unknown;
}

export interface PocketSynthesisProvenance {
  provider: "pocket";
  runtimeRelease: string | null;
  runtimeSource: PocketTTSSource | null;
  runtimeArtifact: string | null;
  executableVersion: string | null;
  modelId: string;
  modelRevision: string | null;
  voiceId: string;
  voiceProfileRevision: string | null;
  quantization: PocketQuantization | null;
}

export interface TTSAdapterContext {
  settings: Settings;
  tts: TTSSettings;
  config: TTSProviderSettings;
  apiKey?: string;
  borrowedFrom?: { id: string; name: string; provider: string };
  notice?: (message: string) => void;
}

export interface TTSSynthesizeRequest {
  signal?: AbortSignal;
  language?: string;
  text: string;
  model: string;
  voice?: string;
  responseFormat: string;
  speed?: number;
  instructions?: string;
  preset?: Record<string, unknown>;
  voiceProfile?: TTSVoiceProfile;
  /** Ask the adapter to return measured word timings when it can. */
  includeTimings?: boolean;
}

export interface TTSAudioResult {
  audioUrl: string;
  audioData?: ArrayBuffer;
  mimeType?: string;
  durationSec?: number;
  rawOutput: Record<string, unknown>;
  /** Measured word timings, present only when the provider returned alignment data. */
  wordTimings?: WordTiming[];
}

export interface TTSProviderAdapter {
  id: TTSProviderId;
  label: string;
  kind: TTSProviderKind;
  auth: TTSAdapterAuth;
  capabilities: TTSAdapterCapabilities;
  /** Whether the adapter can provide a model picker rather than free text. */
  canEnumerateModels?: boolean;
  listModels(ctx: TTSAdapterContext): Promise<TTSModelInfo[]>;
  listVoices(ctx: TTSAdapterContext, modelId: string): Promise<TTSVoiceInfo[]>;
  resolveProvenance?(
    ctx: TTSAdapterContext,
    request: Pick<TTSSynthesizeRequest, "model" | "voice" | "voiceProfile">,
  ): Promise<PocketSynthesisProvenance>;
  synthesize(ctx: TTSAdapterContext, request: TTSSynthesizeRequest): Promise<TTSAudioResult>;
}
