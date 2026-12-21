import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { TTSSettings } from "../TTSSettings";
import { useSettingsStore } from "../../../stores/settingsStore";
import { createDefaultTTSSettings } from "../../../utils/ttsSettings";
import { generateSpeech } from "../../../api/tts";

vi.mock("../../../api/tts", async (original) => ({
  ...(await original<typeof import("../../../api/tts")>()),
  generateSpeech: vi.fn(async () => ({ audioUrl: "data:audio/wav;base64,AA==" })),
}));
vi.mock("../../../api/hfModels", async (original) => ({
  ...(await original<typeof import("../../../api/hfModels")>()),
  getInstalledHfModels: vi.fn(async () => []),
}));

afterEach(() => vi.unstubAllGlobals());

it("generates the welcome sample with Michael and previews Heart without changing the default", async () => {
  const play = vi.fn(async () => {});
  const pause = vi.fn();
  vi.stubGlobal("Audio", class { play = play; pause = pause; });
  useSettingsStore.setState(({ settings }) => ({
    settings: { ...settings, tts: {
      ...createDefaultTTSSettings(), provider: "kokoro", enabled: true, defaultVoiceId: "kokoro-builtin-af_heart",
    } },
  }));
  const { container } = render(<TTSSettings />);
  const row = (name: string) => within(screen.getAllByText(name).find(el => el.tagName === "P")!.parentElement!.parentElement!);
  fireEvent.click(row("Michael (American)").getByText("Set Default"));
  await waitFor(() => expect(useSettingsStore.getState().settings.tts.providers.kokoro.voiceId).toBe("am_michael"));
  fireEvent.click(screen.getByRole("button", { name: "Generate Audio" }));
  await waitFor(() => expect(container.querySelector("audio")).toHaveAttribute("autoplay"));
  expect(generateSpeech).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
    text: expect.stringContaining("Welcome to Plethora"), voiceId: "kokoro-builtin-am_michael",
  }));
  fireEvent.click(row("Heart (American)").getByText("Preview"));
  await waitFor(() => expect(play).toHaveBeenCalledOnce());
  expect(generateSpeech).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ voiceId: "af_heart" }));
  fireEvent.click(row("Heart (American)").getByText("Stop"));
  expect(pause).toHaveBeenCalledOnce();
  expect(useSettingsStore.getState().settings.tts.defaultVoiceId).toBe("kokoro-builtin-am_michael");
});
