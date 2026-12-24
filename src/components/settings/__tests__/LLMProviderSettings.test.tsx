import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, renderWithProviders, screen, waitFor } from "../../../test/utils";
import { LLMProviderSettings, type LLMProviderConfig } from "../LLMProviderSettings";
import * as llmApi from "../../../api/llm";

const openRouterProvider: LLMProviderConfig = {
  id: "or-1",
  provider: "openrouter",
  name: "My OpenRouter",
  apiKey: "sk-test",
  baseUrl: "https://openrouter.ai/api/v1",
  model: "anthropic/claude-3.5-sonnet",
  enabled: true,
  temperature: 0.7,
  maxTokens: 4096,
  modelPricing: {
    "anthropic/claude-3.5-sonnet": {
      id: "anthropic/claude-3.5-sonnet",
      name: "Claude 3.5 Sonnet",
      context_length: 200000,
      pricing: {
        prompt: 0.003,
        completion: 0.015,
        cache_read: 0.0003,
        cache_write: 0.00375,
      },
    },
  },
};

describe("LLMProviderSettings", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders a saved OpenRouter provider's stored per-1K prices without a refresh click", () => {
    renderWithProviders(
      <LLMProviderSettings
        providers={[openRouterProvider]}
        onAddProvider={vi.fn()}
        onUpdateProvider={vi.fn()}
        onRemoveProvider={vi.fn()}
        onTestConnection={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTitle("Edit provider"));

    // Dropdown option carries in/out prices seeded from stored modelPricing.
    expect(screen.getByText(/in: \$0\.0030 per 1K tokens/)).toBeTruthy();
    expect(screen.getByText(/out: \$0\.0150 per 1K tokens/)).toBeTruthy();

    // Pricing panel for the selected model is populated from stored pricing,
    // including the cache fields, without any Refresh Models call.
    expect(screen.getByText("$0.0030 per 1K tokens", { exact: true })).toBeTruthy();
    expect(screen.getByText("$0.0150 per 1K tokens", { exact: true })).toBeTruthy();
    expect(screen.getByText("$0.3 per 1M tokens", { exact: true })).toBeTruthy();
    expect(screen.getByText("$0.0037 per 1K tokens", { exact: true })).toBeTruthy();
  });

  it("renders Context Window selector and presets for OpenRouter provider", () => {
    renderWithProviders(
      <LLMProviderSettings
        providers={[openRouterProvider]}
        onAddProvider={vi.fn()}
        onUpdateProvider={vi.fn()}
        onRemoveProvider={vi.fn()}
        onTestConnection={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTitle("Edit provider"));

    expect(screen.getAllByText(/context window/i).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: /^auto$/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: "4K" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "8K" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "16K" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "32K" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "64K" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "128K" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "CUSTOM" })).toBeTruthy();
  });

  it("persists contextWindowTokens and contextWindowPreset when updating an OpenRouter provider", () => {
    const onUpdateProvider = vi.fn();
    renderWithProviders(
      <LLMProviderSettings
        providers={[openRouterProvider]}
        onAddProvider={vi.fn()}
        onUpdateProvider={onUpdateProvider}
        onRemoveProvider={vi.fn()}
        onTestConnection={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTitle("Edit provider"));

    // Click 64K preset
    fireEvent.click(screen.getByText("64K"));

    // Click Save Changes (or Update Provider button)
    const saveButton = screen.getByRole("button", { name: /update provider|save changes|save/i });
    fireEvent.click(saveButton);

    expect(onUpdateProvider).toHaveBeenCalledWith(
      "or-1",
      expect.objectContaining({
        contextWindowTokens: 65536,
        contextWindowPreset: "64k",
      })
    );
  });

  it("supports Custom (OpenAI-Compatible) with no default model and auto-fetches models when Base URL is entered", async () => {
    const onAddProvider = vi.fn();
    const getModelsSpy = vi.spyOn(llmApi, "getAvailableModels").mockResolvedValue([
      {
        id: "mlx-community/Qwen2.5-7B-Instruct-4bit",
        name: "mlx-community/Qwen2.5-7B-Instruct-4bit",
        context_length: 32768,
      },
      {
        id: "mlx-community/Llama-3.2-3B-Instruct-4bit",
        name: "mlx-community/Llama-3.2-3B-Instruct-4bit",
      },
    ]);

    renderWithProviders(
      <LLMProviderSettings
        providers={[]}
        onAddProvider={onAddProvider}
        onUpdateProvider={vi.fn()}
        onRemoveProvider={vi.fn()}
        onTestConnection={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /add provider/i }));
    fireEvent.click(screen.getByRole("button", { name: /custom \(openai-compatible\)/i }));

    // Custom provider starts with empty Base URL and empty Model (no forced default model).
    const baseUrlInput = screen.getByPlaceholderText("http://localhost:8000/v1") as HTMLInputElement;
    const modelInput = screen.getByPlaceholderText(/auto-filled after entering base url/i) as HTMLInputElement;
    expect(baseUrlInput.value).toBe("");
    expect(modelInput.value).toBe("");
    expect((screen.getByTestId("provider-form-submit") as HTMLButtonElement).disabled).toBe(true);

    // Enter oMLX endpoint URL -> triggers debounced auto-fetch and selects the first returned model.
    fireEvent.change(baseUrlInput, { target: { value: "http://localhost:8000" } });

    await waitFor(() => {
      expect(getModelsSpy).toHaveBeenCalledWith("custom", undefined, "http://localhost:8000");
    }, { timeout: 2000 });

    await waitFor(() => {
      expect(modelInput.value).toBe("mlx-community/Qwen2.5-7B-Instruct-4bit");
    });

    fireEvent.click(screen.getByTestId("provider-form-submit"));

    expect(onAddProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "custom",
        name: "Custom",
        apiKey: "",
        baseUrl: "http://localhost:8000",
        model: "mlx-community/Qwen2.5-7B-Instruct-4bit",
      })
    );
  });

  it("shows an inline error if auto-fetch fails and still allows manual model entry", async () => {
    const onAddProvider = vi.fn();
    vi.spyOn(llmApi, "getAvailableModels").mockRejectedValue(
      new Error("OpenAI-compatible models API error (404 Not Found)")
    );

    renderWithProviders(
      <LLMProviderSettings
        providers={[]}
        onAddProvider={onAddProvider}
        onUpdateProvider={vi.fn()}
        onRemoveProvider={vi.fn()}
        onTestConnection={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /add provider/i }));
    fireEvent.click(screen.getByRole("button", { name: /custom \(openai-compatible\)/i }));

    const baseUrlInput = screen.getByPlaceholderText("http://localhost:8000/v1");
    fireEvent.change(baseUrlInput, { target: { value: "http://localhost:8000/v1" } });

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("404 Not Found");
    }, { timeout: 2000 });

    // User can still enter a model ID manually and save.
    const modelInput = screen.getByPlaceholderText(/auto-filled after entering base url/i);
    fireEvent.change(modelInput, { target: { value: "my-local-mlx-model" } });
    fireEvent.click(screen.getByTestId("provider-form-submit"));

    expect(onAddProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "custom",
        baseUrl: "http://localhost:8000/v1",
        model: "my-local-mlx-model",
      })
    );
  });
});
