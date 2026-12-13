import { expect, it } from "vitest";
import { videoReadingCheckpoint } from "./videoCheckpoint";

it("captures the current media second for the resume checkpoint", () => {
  const checkpoint = videoReadingCheckpoint("video", { documentId: "video", seconds: 61.4 }, 25, null);
  expect(checkpoint).toEqual({ type: "time", seconds: 61 });
});

it("uses the saved position or true starting point rather than another video's position", () => {
  const other = { documentId: "other", seconds: 99 };
  expect(videoReadingCheckpoint("video", other, undefined, '{"type":"time","seconds":42}')).toEqual({ type: "time", seconds: 42 });
  expect(videoReadingCheckpoint("video", other, 23, null)).toEqual({ type: "time", seconds: 23 });
  expect(videoReadingCheckpoint("video", other, undefined, null)).toEqual({ type: "time", seconds: 0 });
});
