import { describe, expect, it } from "vitest";
import { parseVoiceMetadata } from "../VoiceBrowser";

describe("voice browser metadata", () => {
  it("parses the documented vendor naming conventions", () => {
    expect(parseVoiceMetadata({ id: "aura-2-thalia-en", vendor: "Deepgram" }).language).toBe("en");
    expect(parseVoiceMetadata({ id: "af_bella", vendor: "Kokoro" })).toMatchObject({
      language: "en-US",
      gender: "female",
      style: "American",
    });
    expect(parseVoiceMetadata({ id: "bm_george", vendor: "Kokoro" })).toMatchObject({
      language: "en-GB",
      gender: "male",
      style: "British",
    });
    expect(parseVoiceMetadata({ id: "en_paul_happy", vendor: "Voxtral" })).toMatchObject({ language: "en", style: "happy" });
    expect(parseVoiceMetadata({ id: "en-US-Harper:MAI-Voice-2", vendor: "Microsoft" }).language).toBe("en-US");
  });

  it("leaves unrecognized identifiers untagged", () => {
    expect(parseVoiceMetadata({ id: "Zephyr", vendor: "Google" })).toEqual({});
  });
});
