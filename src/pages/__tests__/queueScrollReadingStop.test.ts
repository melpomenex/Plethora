import { expect, it, vi } from "vitest";
import { initial } from "../../lib/readingContinuation/model";
import type { ReaderContext } from "../../lib/readingContinuation/storage";
import { nextEligibleReadingSlot } from "../queueScrollReadingStop";

function row(state = initial()): ReaderContext {
  return { owner: "owner", generation: "g", revision: "r", currentRequest: null, position: null, state, heads: {} };
}

it("skips duplicate wrappers and a newly postponed document without reordering non-document slots", async () => {
  const slots = [
    { type: "document", documentId: "first" },
    { type: "document", documentId: "first" },
    { type: "document", documentId: "later" },
    { type: "flashcard" },
    { type: "document", documentId: "available" },
  ];
  const state = initial();
  state.intent.skip = 100;
  const read = vi.fn(async () => row(state));
  expect(await nextEligibleReadingSlot(slots, 0, read, () => 99, () => true)).toBe(3);
  expect(read).toHaveBeenCalledExactlyOnceWith("later");
  expect(await nextEligibleReadingSlot(slots, 0, read, () => 100, () => true)).toBe(2);
});

it("leaves the reader open after tab changes or a failed eligibility lookup", async () => {
  const slots = [{ type: "document", documentId: "first" }, { type: "document", documentId: "next" }];
  let active = true;
  const readAfterSwitch = async () => {
    active = false;
    return row();
  };
  expect(await nextEligibleReadingSlot(slots, 0, readAfterSwitch, () => 0, () => active)).toBeNull();
  const readFailure = async () => { throw Error("Paused"); };
  expect(await nextEligibleReadingSlot(slots, 0, readFailure, () => 0, () => true)).toBeNull();
});

it("uses the real document ID for promoted podcast slots and skips its duplicate wrapper", async () => {
  const slots = [
    { type: "podcast", podcastEpisode: { id: "episode" } },
    { type: "document", documentId: "promoted-source" },
    { type: "document", documentId: "next-source" },
  ];
  const read = vi.fn(async () => row());
  expect(await nextEligibleReadingSlot(slots, 0, read, () => 0, () => true, {
    episode: "promoted-source",
  })).toBe(2);
  expect(read).toHaveBeenCalledExactlyOnceWith("next-source");
});
