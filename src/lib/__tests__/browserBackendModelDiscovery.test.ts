import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { browserInvoke } from "../browser-backend";

describe("browser backend model discovery", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("loads a custom llama.cpp model from a local OpenAI-compatible /models endpoint without an API key", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          { id: "Qwopus3.5-27B-v3.5" },
        ],
      }),
    }) as typeof fetch;

    const models = await browserInvoke<Array<{ id: string; name: string }>>("llm_get_models", {
      provider: "openai",
      baseUrl: "http://localhost:8080/v1",
      apiKey: "",
    });

    expect(global.fetch).toHaveBeenCalledWith("http://localhost:8080/v1/models", { headers: {} });
    expect(models).toEqual([
      {
        id: "Qwopus3.5-27B-v3.5",
        name: "Qwopus3.5-27B-v3.5",
      },
    ]);
  });

  it("discovers models for a custom OpenAI-compatible provider (e.g. oMLX) by falling back to /v1/models on 404", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        text: async () => JSON.stringify({ detail: "Not Found" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          data: [
            { id: "mlx-community/Qwen2.5-7B-Instruct-4bit", max_model_len: 32768 },
          ],
        }),
      });
    global.fetch = fetchMock as typeof fetch;

    const models = await browserInvoke<Array<{ id: string; name: string; context_length?: number }>>("llm_get_models", {
      provider: "custom",
      baseUrl: "http://localhost:8000",
      apiKey: "",
    });

    expect(fetchMock).toHaveBeenNthCalledWith(1, "http://localhost:8000/models", { headers: {} });
    expect(fetchMock).toHaveBeenNthCalledWith(2, "http://localhost:8000/v1/models", { headers: {} });
    expect(models).toEqual([
      {
        id: "mlx-community/Qwen2.5-7B-Instruct-4bit",
        name: "mlx-community/Qwen2.5-7B-Instruct-4bit",
        context_length: 32768,
      },
    ]);
  });
});
