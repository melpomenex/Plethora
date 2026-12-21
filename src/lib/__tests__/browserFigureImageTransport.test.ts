import { beforeEach as beforeProviderTest } from "vitest";
import { setCloudAiDisclosurePresenter } from "../privacy/cloudAiDisclosure";

// Exercise the mocked provider after an explicit consent decision.
beforeProviderTest(() => setCloudAiDisclosurePresenter(async () => true));

import { afterEach, expect, it, vi } from "vitest";
import { browserChatCompletion } from "../browserLlmTransport";

afterEach(() => vi.unstubAllGlobals());

const messages = [
  { role: "system" as const, content: "Describe this crop" },
  { role: "user" as const, content: [
    { type: "text" as const, text: "Visible crop" },
    { type: "image_url" as const, imageUrl: "data:image/png;base64,YQ==" },
  ] },
];

it("pins cloud figure requests and preserves exact image bytes as an OpenAI multipart input", async () => {
  const fetch = vi.fn(async (_url: string, _options: RequestInit) =>
    new Response(JSON.stringify({ choices: [{ message: { content: "done" } }] })));
  vi.stubGlobal("fetch", fetch);
  await expect(browserChatCompletion({
    provider: "openrouter", apiKey: "test", model: "openai/gpt-4o", pinEndpoint: true, messages, maxTokens: 1024,
  })).resolves.toMatchObject({ content: "done" });
  expect(fetch).toHaveBeenCalledTimes(1);
  const [url, options] = fetch.mock.calls[0];
  expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
  expect(options).toMatchObject({ redirect: "error", referrerPolicy: "no-referrer", credentials: "omit" });
  expect(JSON.parse(options.body as string)).toMatchObject({
    max_tokens: 1024,
    messages: [{ role: "system" }, { role: "user", content: [
      { type: "text", text: "Visible crop" }, { type: "image_url", image_url: { url: "data:image/png;base64,YQ==" } },
    ] }],
  });
});

it("uses the pinned local Ollama endpoint and native image array", async () => {
  const fetch = vi.fn(async (_url: string, _options: RequestInit) =>
    new Response(JSON.stringify({ message: { content: "done" }, done_reason: "stop" })));
  vi.stubGlobal("fetch", fetch);
  await expect(browserChatCompletion({
    provider: "ollama", model: "llava", baseUrl: "http://127.0.0.1:11434/v1/", pinEndpoint: true, messages, maxTokens: 3000,
  })).resolves.toMatchObject({ content: "done" });
  expect(fetch).toHaveBeenCalledTimes(1);
  const [url, options] = fetch.mock.calls[0];
  expect(url).toBe("http://127.0.0.1:11434/api/chat");
  expect(JSON.parse(options.body as string)).toMatchObject({
    messages: [{ role: "system" }, { role: "user", content: "Visible crop", images: ["YQ=="] }],
    options: { num_predict: 3000 },
  });
});

it("never exposes service errors that might echo an uploaded crop", async () => {
  const fetch = vi.fn(async () => new Response("provider echo that contains input", { status: 400 }));
  vi.stubGlobal("fetch", fetch);
  await expect(browserChatCompletion({
    provider: "openai", model: "gpt-4o", apiKey: "test", pinEndpoint: true, messages,
  })).rejects.toThrow(/^Pinned model request failed\.$/);
  expect(fetch).toHaveBeenCalledTimes(1);
});
