import { expect, it, vi } from "vitest";
import type { AudioPlaybackOwner } from "../../../services/audio/audioPlaybackOwner";
import type { AudioPlaybackSnapshot, AudioSourceKey } from "../../../types/audioEdition";
import type { SessionPlayback } from "../guidedSessionController";

const scope = vi.hoisted(() => ({
  capture: vi.fn(() => "session/media"),
  matches: vi.fn(() => true),
  bind: vi.fn((_tabId: string, _playback: SessionPlayback) => {}),
}));

vi.mock("../guidedSessionController", () => ({
  guidedSessionController: {
    capturePlaybackScope: scope.capture,
    matchesPlaybackScope: scope.matches,
    bindPlayback: scope.bind,
  },
}));

import { captureSessionAudio } from "../sessionMedia";

const podcast: AudioSourceKey = { profileKey: "local", kind: "podcast", sourceId: "episode-1" };

function snapshot(overrides: Partial<AudioPlaybackSnapshot> = {}): AudioPlaybackSnapshot {
  return {
    sourceKey: podcast, ownerEpoch: "audio-owner", generation: 1, playIntent: true,
    state: "playing", positionSec: 120, globalPositionSec: 120, playbackRate: 1,
    ...overrides,
  } as AudioPlaybackSnapshot;
}

it("counts the claimed playing generation and flushes its current position on timeout", async () => {
  let current = snapshot();
  const pause = vi.fn(async () => { current = snapshot({ state: "paused", playIntent: false, positionSec: 125 }); });
  const flush = vi.fn(async () => {});
  const owner = { getSnapshot: () => current, pause, flush } as unknown as AudioPlaybackOwner;
  captureSessionAudio("podcast-tab")(owner, podcast);
  const [, playback] = scope.bind.mock.calls.at(-1)!;
  expect(playback.playing()).toBe(true);
  current = snapshot({ state: "buffering" });
  expect(playback.playing()).toBe(false);
  await playback.checkpoint();
  expect(pause).toHaveBeenCalledExactlyOnceWith("user");
  expect(flush).toHaveBeenCalledExactlyOnceWith(true);
});

it("leaves a successor source or playback generation independent of the session", async () => {
  let current = snapshot();
  const owner = { getSnapshot: () => current, pause: vi.fn(), flush: vi.fn() } as unknown as AudioPlaybackOwner;
  captureSessionAudio("podcast-tab")(owner, podcast);
  const [, playback] = scope.bind.mock.calls.at(-1)!;
  current = snapshot({ generation: 2 });
  expect(playback.playing()).toBe(false);
  await playback.checkpoint();
  current = snapshot({ sourceKey: { ...podcast, sourceId: "independent-episode" } });
  await playback.checkpoint();
  expect(owner.pause).not.toHaveBeenCalled();
  expect(owner.flush).not.toHaveBeenCalled();
});
