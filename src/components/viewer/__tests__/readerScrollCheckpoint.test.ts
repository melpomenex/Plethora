import { describe, expect, it } from "vitest";
import { readerScrollCheckpoint } from "../readerScrollCheckpoint";

describe("cross-device reader checkpoints", () => {
  const blank = { pageNumber: 1, scrollPercent: 0, clientHeight: 0 };
  it("does not write an invented position when opening fails", () => {
    expect(readerScrollCheckpoint("pdf", null)).toBeNull();
    expect(readerScrollCheckpoint("pdf", blank)).toBeNull();
    expect(readerScrollCheckpoint("html", blank)).toBeNull();
  });
  it.each(["epub", "audio", "video", "youtube"])("never overwrites the %s renderer checkpoint", (type) => {
    expect(readerScrollCheckpoint(type, { ...blank, clientHeight: 100 })).toBeNull();
  });
  it("preserves real page and scroll movements including a deliberate return to the top", () => {
    expect(readerScrollCheckpoint("pdf", { ...blank, pageNumber: 2, clientHeight: 100 })).toMatchObject({ type: "page", page: 2 });
    expect(readerScrollCheckpoint("html", { ...blank, scrollPercent: 58, clientHeight: 100 })).toMatchObject({ type: "scroll", percent: 58 });
    expect(readerScrollCheckpoint("markdown", { ...blank, clientHeight: 100 })).toMatchObject({ type: "scroll", percent: 0 });
    expect(readerScrollCheckpoint("other", { ...blank, scrollPercent: 42, clientHeight: 100 })).toMatchObject({ type: "scroll", percent: 42 });
    expect(readerScrollCheckpoint("txt", { ...blank, scrollPercent: 15, clientHeight: 100 })).toMatchObject({ type: "scroll", percent: 15 });
  });
});
