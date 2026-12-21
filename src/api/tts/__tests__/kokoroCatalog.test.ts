import { describe, expect, it } from "vitest";
import {
  KOKORO_V1_0_MODEL_ID,
  KOKORO_V1_0_SAMPLE_RATE,
  KOKORO_V1_0_SHA256,
  KOKORO_V1_0_VOICES,
  filterKokoroVoices,
  getKokoroPreviewPhrase,
  getKokoroVoiceById,
  getKokoroVoiceBySid,
  resolveKokoroSpeakerId,
  validateKokoroVoiceBlend,
} from "../kokoroCatalog";

describe("kokoro v1.0 catalog", () => {
  it("contains all 54 verified speaker IDs sequentially from 0 to 53", () => {
    expect(KOKORO_V1_0_MODEL_ID).toBe("kokoro-int8-multi-lang-v1_0");
    expect(KOKORO_V1_0_SAMPLE_RATE).toBe(24_000);
    expect(KOKORO_V1_0_SHA256).toHaveLength(64);
    expect(KOKORO_V1_0_VOICES).toHaveLength(54);
    expect(KOKORO_V1_0_VOICES.map((v) => v.sid)).toEqual(
      Array.from({ length: 54 }, (_, i) => i),
    );
  });

  it("maps required key voices to exact v1.0 speaker IDs", () => {
    expect(getKokoroVoiceById("af_bella")?.sid).toBe(2);
    expect(getKokoroVoiceById("af_heart")?.sid).toBe(3);
    expect(getKokoroVoiceById("am_michael")?.sid).toBe(16);
    expect(getKokoroVoiceById("em_santa")?.sid).toBe(53);
    expect(getKokoroVoiceBySid(16)?.id).toBe("am_michael");
    expect(resolveKokoroSpeakerId("af_heart")).toBe(3);
    expect(resolveKokoroSpeakerId("kokoro-builtin-am_michael")).toBe(16);
    expect(resolveKokoroSpeakerId("16")).toBe(16);
    expect(resolveKokoroSpeakerId(54)).toBeUndefined();
  });

  it("filters voices by language, accent, gender, and query", () => {
    const british = filterKokoroVoices({ language: "en-GB", accent: "British" });
    expect(british.map((v) => v.id)).toEqual([
      "bf_alice",
      "bf_emma",
      "bf_isabella",
      "bf_lily",
      "bm_daniel",
      "bm_fable",
      "bm_george",
      "bm_lewis",
    ]);
    expect(filterKokoroVoices({ query: "michael" }).map((v) => v.id)).toEqual(["am_michael"]);
  });

  it("provides localized preview phrases", () => {
    expect(getKokoroPreviewPhrase("es")).toContain("Hola");
    expect(getKokoroPreviewPhrase("ja")).toContain("こんにちは");
    expect(getKokoroPreviewPhrase("en-US")).toContain("Kokoro");
  });

  it("validates voice blends conservatively", () => {
    expect(
      validateKokoroVoiceBlend({
        primaryVoiceId: "af_heart",
        secondaryVoiceId: "af_bella",
        primaryWeight: 0.6,
      }),
    ).toEqual({ valid: true });

    expect(
      validateKokoroVoiceBlend({
        primaryVoiceId: "af_heart",
        secondaryVoiceId: "ff_siwis",
        primaryWeight: 0.5,
      }).valid,
    ).toBe(false);
  });
});
