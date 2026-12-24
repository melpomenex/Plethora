import { describe, expect, it } from "vitest";
import {
  isLocalBaseUrl,
  isValidHttpBaseUrl,
  normalizeOpenAICompatibleBaseUrl,
  providerRequiresApiKey,
} from "../llmProviderUtils";

describe("llmProviderUtils", () => {
  it("treats localhost OpenAI-compatible endpoints as local", () => {
    expect(isLocalBaseUrl("http://localhost:8080/v1")).toBe(true);
    expect(isLocalBaseUrl("http://127.0.0.1:11434/v1")).toBe(true);
    expect(isLocalBaseUrl("https://api.openai.com/v1")).toBe(false);
  });

  it("does not require an API key for local openai-compatible or custom endpoints, but still requires one for cloud providers", () => {
    expect(providerRequiresApiKey("openai", "http://localhost:8080/v1")).toBe(false);
    expect(providerRequiresApiKey("openai", "https://api.openai.com/v1")).toBe(true);
    expect(providerRequiresApiKey("anthropic", "https://api.anthropic.com/v1")).toBe(true);
    expect(providerRequiresApiKey("ollama", "http://localhost:11434/v1")).toBe(false);
    expect(providerRequiresApiKey("custom", "http://localhost:8000/v1")).toBe(false);
    expect(providerRequiresApiKey("custom", "https://my-gateway.example.com/v1")).toBe(false);
  });

  it("normalizes OpenAI-compatible base URLs and validates HTTP(S) endpoints", () => {
    expect(normalizeOpenAICompatibleBaseUrl(" http://localhost:8000/v1/ ")).toBe("http://localhost:8000/v1");
    expect(normalizeOpenAICompatibleBaseUrl("http://localhost:8000/v1/chat/completions")).toBe("http://localhost:8000/v1");
    expect(normalizeOpenAICompatibleBaseUrl("http://localhost:8000/v1/models/")).toBe("http://localhost:8000/v1");
    expect(isValidHttpBaseUrl("http://localhost:8000")).toBe(true);
    expect(isValidHttpBaseUrl("https://example.com/v1")).toBe(true);
    expect(isValidHttpBaseUrl("not-a-url")).toBe(false);
    expect(isValidHttpBaseUrl("")).toBe(false);
  });

  it("always requires an API key for DeepSeek, even against a local-looking base URL", () => {
    expect(providerRequiresApiKey("deepseek", "https://api.deepseek.com/v1")).toBe(true);
    expect(providerRequiresApiKey("deepseek", "http://localhost:8080/v1")).toBe(true);
    expect(providerRequiresApiKey("deepseek", undefined)).toBe(true);
  });
});
