import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../api/audioEditions";
import * as pocketTts from "../../api/pocketTts";
import { pocketAdapter } from "../../api/tts/providers/pocket";
import { decodeBase64DataUrl } from "../../api/tts/providers/shared";
import type { PocketSynthesisProvenance } from "../../api/tts/types";
import type { AudioEdition, AudioEditionSection } from "../../types/audioEdition";
import { useAudioEditionGenerationStore } from "../audioEditionGenerationStore";

vi.mock("../../api/audioEditions", () => ({
  getAudioEdition: vi.fn(),
  getAudioEditionSections: vi.fn(),
  getPocketAudioEditionSource: vi.fn(),
  publishPocketAudioEditionSection: vi.fn(),
  saveAudioEditionAnchors: vi.fn(),
  updateAudioEditionSectionStatus: vi.fn(),
  updateAudioEditionStatus: vi.fn(),
}));

const provenance: PocketSynthesisProvenance = {
  provider: "pocket",
  runtimeRelease: "v4.0.1",
  runtimeSource: "native",
  runtimeArtifact: "verified-artifact",
  executableVersion: "3.3.0",
  modelId: "french",
  modelRevision: "pinned-revision",
  voiceId: "estelle",
  voiceProfileRevision: null,
  quantization: "auto",
};

function section(id: string, generationStatus: AudioEditionSection["generationStatus"]): AudioEditionSection {
  return {
    id,
    generationStatus,
    editionId: "pocket-edition",
    sectionIndex: id === "chapter-1" ? 0 : 1,
    title: id,
    characterCount: 27,
    audioMimeType: "audio/wav",
    durationSec: generationStatus === "ready" ? 4 : 0,
    audioFilePath: generationStatus === "ready" ? "pocket-audio-editions/durable/first.wav" : null,
    retryCount: 0,
    cacheKey: id,
    createdAt: 0,
    updatedAt: 0,
  };
}

describe("Pocket TTS Audio Edition resume", () => {
  const edition: AudioEdition = {
    id: "pocket-edition",
    status: "generating",
    provider: "pocket",
    model: provenance.modelId,
    voice: provenance.voiceId,
    sourceDocumentId: "document",
    sourceRevisionHash: "document-revision",
    generationSettings: JSON.stringify({
      language: "fr",
      pocketProvenance: provenance,
      pocketQuantization: "auto",
      pocketThreads: 2,
      pronunciationDictionary: { narrateur: "narrator" },
    }),
    totalDurationSec: 4,
    createdAt: 0,
    updatedAt: 0,
  };
  const source = "La voix du narrateur reprend.";
  const first = section("chapter-1", "ready");
  const second = section("chapter-2", "generating");
  const wave = new ArrayBuffer(50);

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.resetAllMocks();
    useAudioEditionGenerationStore.setState({ jobs: {}, activeJobs: [] });
    vi.mocked(api.getAudioEdition).mockResolvedValue(edition);
    vi.mocked(api.getAudioEditionSections).mockResolvedValue([first, second]);
    vi.mocked(api.getPocketAudioEditionSource).mockResolvedValue({ [second.id]: source });
    vi.spyOn(pocketAdapter, "resolveProvenance").mockResolvedValue(provenance);
    vi.spyOn(pocketAdapter, "synthesize").mockResolvedValue({
      audioUrl: "blob:chapter-2",
      audioData: wave,
      durationSec: 3,
      rawOutput: { pocketProvenance: provenance },
    });
  });

  it("resumes with saved source text and checkpoints only missing audio", async () => {
    vi.mocked(api.getAudioEditionSections)
      .mockResolvedValueOnce([first, second])
      .mockResolvedValueOnce([first, section(second.id, "ready")]);

    await useAudioEditionGenerationStore.getState().resumeJob(edition.id);
    await vi.waitFor(() => {
      expect(useAudioEditionGenerationStore.getState().jobs[edition.id]?.status).toBe("completed");
    });

    expect(pocketAdapter.synthesize).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ config: expect.objectContaining({ pocketThreads: 2, pocketQuantization: "auto" }) }),
      expect.objectContaining({
        text: "La voix du narrator reprend.",
        model: provenance.modelId,
        voice: provenance.voiceId,
        language: "fr",
        responseFormat: "wav",
        signal: expect.any(AbortSignal),
      }),
    );
    expect(api.publishPocketAudioEditionSection).toHaveBeenCalledExactlyOnceWith(second.id, wave);
    expect(api.updateAudioEditionSectionStatus).not.toHaveBeenCalledWith(first.id, expect.anything());
    expect(api.saveAudioEditionAnchors).toHaveBeenCalledWith(second.id, expect.any(Array));
  });

  it("pauses before synthesis if the installed runtime changed", async () => {
    vi.mocked(pocketAdapter.resolveProvenance!).mockResolvedValue({
      ...provenance,
      runtimeRelease: "another-release",
    });

    await useAudioEditionGenerationStore.getState().resumeJob(edition.id);

    expect(pocketAdapter.synthesize).not.toHaveBeenCalled();
    expect(api.publishPocketAudioEditionSection).not.toHaveBeenCalled();
    expect(useAudioEditionGenerationStore.getState().jobs[edition.id]).toMatchObject({
      status: "paused", completedSections: 1, error: expect.stringMatching(/original configuration/),
    });
  });

  it("keeps finished sections when actual synthesis reports a different voice revision", async () => {
    vi.mocked(pocketAdapter.synthesize).mockResolvedValue({
      audioUrl: "blob:unpublished",
      audioData: wave,
      rawOutput: { pocketProvenance: { ...provenance, voiceProfileRevision: "different" } },
    });

    await useAudioEditionGenerationStore.getState().resumeJob(edition.id);
    await vi.waitFor(() => {
      expect(useAudioEditionGenerationStore.getState().jobs[edition.id]?.status).toBe("paused");
    });

    expect(api.saveAudioEditionAnchors).not.toHaveBeenCalled();
    expect(api.publishPocketAudioEditionSection).not.toHaveBeenCalled();
    expect(api.updateAudioEditionSectionStatus).toHaveBeenLastCalledWith(second.id, "queued");
  });

  it("decodes data URLs directly without fetch when audioData is omitted", async () => {
    const payload = new Uint8Array([82, 73, 70, 70, 1, 2, 3, 4]);
    const dataUrl = `data:audio/wav;base64,${btoa(String.fromCharCode(...payload))}`;
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Load failed"));
    vi.mocked(api.getAudioEditionSections)
      .mockResolvedValueOnce([first, second])
      .mockResolvedValueOnce([first, section(second.id, "ready")]);
    vi.mocked(pocketAdapter.synthesize).mockResolvedValue({
      audioUrl: dataUrl,
      durationSec: 3,
      rawOutput: { pocketProvenance: provenance },
    });

    await useAudioEditionGenerationStore.getState().resumeJob(edition.id);
    await vi.waitFor(() => {
      expect(useAudioEditionGenerationStore.getState().jobs[edition.id]?.status).toBe("completed");
    });

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(api.publishPocketAudioEditionSection).toHaveBeenCalledTimes(1);
    const published = vi.mocked(api.publishPocketAudioEditionSection).mock.calls[0][1];
    expect(Array.from(new Uint8Array(published))).toEqual(Array.from(payload));
  });

  it("populates audioData in pocketAdapter.synthesize from base64 audio_data", async () => {
    const payload = new Uint8Array([82, 73, 70, 70, 9, 8, 7, 6]);
    const dataUrl = `data:audio/wav;base64,${btoa(String.fromCharCode(...payload))}`;
    vi.mocked(pocketAdapter.synthesize).mockRestore();
    vi.spyOn(pocketTts, "generatePocketSpeech").mockResolvedValue({
      audioUrl: dataUrl,
      durationSec: 2.5,
      result: {
        audio_data: dataUrl,
        sample_rate: 24000,
        duration_sec: 2.5,
        runtime_source: "native",
        runtime_release: provenance.runtimeRelease,
        artifact_sha256: provenance.runtimeArtifact,
        executable_version: provenance.executableVersion,
        model_revision: provenance.modelRevision,
        voice_profile_revision: null,
        quantization: "auto",
      },
    });

    const result = await pocketAdapter.synthesize(
      { settings: {} as never, tts: {} as never, config: { modelId: provenance.modelId } as never },
      { text: "Bonjour.", model: provenance.modelId, voice: "estelle", responseFormat: "wav" },
    );

    expect(result.audioData).toBeInstanceOf(ArrayBuffer);
    expect(Array.from(new Uint8Array(result.audioData!))).toEqual(Array.from(payload));
    expect(decodeBase64DataUrl("https://example.com/audio.wav")).toBeUndefined();
  });
});
